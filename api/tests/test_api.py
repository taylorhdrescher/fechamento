import json
from datetime import date, datetime, timedelta

from sqlalchemy import select

from app.models import Cobranca, Mensagem, Paciente
from app.pix import evento_pagamento
from app.routers.cobrancas import cabecalhos_assinados
from app.servicos import agora_local, executar_rotina, hoje_local

from .conftest import cadastrar, novo_cliente

CPF = "529.982.247-25"


def criar_paciente(c, **extra):
    dados = {"nome": "Marina Souza", "email": "marina@exemplo.com", "cpf": CPF, "valor_sessao_centavos": 18000} | extra
    r = c.post("/api/pacientes", json=dados)
    assert r.status_code == 201, r.text
    return r.json()


def agendar(c, paciente_id, inicio: datetime, semanas=1):
    r = c.post("/api/sessoes", json={"paciente_id": paciente_id, "inicio": inicio.isoformat(), "repetir_semanas": semanas})
    assert r.status_code == 201, r.text
    return r.json()


def acao(c, sessao_id, nome):
    return c.post(f"/api/sessoes/{sessao_id}/acao", json={"acao": nome})


def ontem_as(hora=10):
    return datetime.combine(hoje_local() - timedelta(days=1), datetime.min.time()).replace(hour=hora)


# --- Conta ------------------------------------------------------------------


def test_login_e_senha_errada():
    with novo_cliente() as c:
        cadastrar(c)
        c.post("/api/auth/sair")
        assert c.get("/api/auth/eu").status_code == 401
        assert c.post("/api/auth/entrar", json={"email": "ana@exemplo.com", "senha": "errada!!"}).status_code == 401
        assert c.post("/api/auth/entrar", json={"email": "ANA@exemplo.com", "senha": "senha-forte-123"}).status_code == 200
        assert c.get("/api/auth/eu").json()["email"] == "ana@exemplo.com"


def test_email_repetido():
    with novo_cliente() as c:
        cadastrar(c)
    with novo_cliente() as outro:
        r = outro.post("/api/auth/cadastro", json={"nome": "X", "email": "ana@exemplo.com", "senha": "outra-senha-1"})
        assert r.status_code in (409, 422)


def test_limite_de_tentativas_de_login():
    with novo_cliente() as c:
        codigos = [c.post("/api/auth/entrar", json={"email": "x@exemplo.com", "senha": "nada"}).status_code for _ in range(10)]
        assert codigos[:8] == [401] * 8
        assert codigos[-1] == 429


def test_csrf_recusa_outra_origem(cliente):
    r = cliente.post("/api/pacientes", json={"nome": "Teste"}, headers={"origin": "https://site-malicioso.example"})
    assert r.status_code == 403


# --- Multi-tenant ------------------------------------------------------------


def test_um_profissional_nao_ve_dados_do_outro(cliente):
    p = criar_paciente(cliente)
    with novo_cliente() as intruso:
        cadastrar(intruso, email="bia@exemplo.com", nome="Bia")
        assert intruso.get("/api/pacientes").json() == []
        assert intruso.get(f"/api/pacientes/{p['id']}").status_code == 404
        assert intruso.get(f"/api/pacientes/{p['id']}/cpf").status_code == 404
        assert intruso.delete(f"/api/pacientes/{p['id']}").status_code == 404
        r = intruso.post("/api/sessoes", json={"paciente_id": p["id"], "inicio": ontem_as().isoformat()})
        assert r.status_code == 404
    assert cliente.get(f"/api/pacientes/{p['id']}").status_code == 200


def test_cpf_fica_criptografado_no_banco(cliente, db):
    p = criar_paciente(cliente)
    salvo = db.get(Paciente, p["id"])
    assert "52998224725" not in salvo.cpf_cifrado
    assert p["cpf_mascarado"] == "***.***.*47-25"
    assert cliente.get(f"/api/pacientes/{p['id']}/cpf").json()["cpf"] == CPF


def test_cpf_invalido(cliente):
    r = cliente.post("/api/pacientes", json={"nome": "Fulano", "cpf": "111.111.111-11"})
    assert r.status_code == 422


# --- Sessões e cobranças -----------------------------------------------------


def test_sessao_realizada_gera_cobranca_e_pix(cliente):
    p = criar_paciente(cliente)
    [s] = agendar(cliente, p["id"], ontem_as())
    r = acao(cliente, s["id"], "realizada")
    assert r.json()["cobranca_status"] == "pendente"
    [cobranca] = cliente.get("/api/cobrancas").json()
    assert cobranca["valor_centavos"] == 18000
    assert cobranca["pix_copia_e_cola"].startswith("000201")
    qr = cliente.get(f"/api/cobrancas/{cobranca['id']}/qr.svg")
    assert qr.status_code == 200 and "<svg" in qr.text and "xmlns" in qr.text


def test_falta_abonada_cancela_a_cobranca(cliente):
    p = criar_paciente(cliente)
    [s] = agendar(cliente, p["id"], ontem_as())
    assert acao(cliente, s["id"], "falta").json()["cobravel"] is True
    assert len(cliente.get("/api/cobrancas").json()) == 1
    assert acao(cliente, s["id"], "abonar").json()["cobravel"] is False
    assert cliente.get("/api/cobrancas").json() == []
    # Desfazer o abono traz a cobrança de volta (a mesma, reativada).
    acao(cliente, s["id"], "desabonar")
    assert len(cliente.get("/api/cobrancas").json()) == 1


def test_choque_de_horario(cliente):
    p = criar_paciente(cliente)
    inicio = ontem_as() + timedelta(days=3)
    agendar(cliente, p["id"], inicio)
    r = cliente.post("/api/sessoes", json={"paciente_id": p["id"], "inicio": (inicio + timedelta(minutes=20)).isoformat()})
    assert r.status_code == 409


def test_repetir_semanas(cliente):
    p = criar_paciente(cliente)
    sessoes = agendar(cliente, p["id"], ontem_as() + timedelta(days=2), semanas=4)
    assert len(sessoes) == 4
    assert datetime.fromisoformat(sessoes[3]["inicio"]) - datetime.fromisoformat(sessoes[0]["inicio"]) == timedelta(weeks=3)


def test_nao_cancela_sessao_ja_paga(cliente):
    p = criar_paciente(cliente)
    [s] = agendar(cliente, p["id"], ontem_as())
    cobranca_id = acao(cliente, s["id"], "realizada").json()["cobranca_id"]
    cliente.post(f"/api/cobrancas/{cobranca_id}/pago-manual")
    assert acao(cliente, s["id"], "cancelar").status_code == 409


def test_pacote_cobra_o_proximo_quando_falta_uma_sessao(cliente):
    p = criar_paciente(cliente, modelo="pacote", sessoes_por_pacote=3, valor_sessao_centavos=10000)
    [primeiro] = cliente.get("/api/cobrancas").json()
    assert primeiro["valor_centavos"] == 30000
    cliente.post(f"/api/cobrancas/{primeiro['id']}/pago-manual")
    sessoes = agendar(cliente, p["id"], ontem_as() - timedelta(weeks=3), semanas=3)
    acao(cliente, sessoes[0]["id"], "realizada")
    assert len(cliente.get("/api/cobrancas?situacao=pendentes").json()) == 0
    acao(cliente, sessoes[1]["id"], "realizada")  # saldo 1 -> cobra o próximo
    pendentes = cliente.get("/api/cobrancas?situacao=pendentes").json()
    assert [c["descricao"] for c in pendentes] == ["Pacote 2 · 3 sessões"]
    acao(cliente, sessoes[2]["id"], "realizada")  # não duplica
    assert len(cliente.get("/api/cobrancas?situacao=pendentes").json()) == 1
    assert cliente.get(f"/api/pacientes/{p['id']}").json()["saldo_pacote"] == 0


# --- Webhook -----------------------------------------------------------------


def _cobranca_pendente(cliente):
    p = criar_paciente(cliente)
    [s] = agendar(cliente, p["id"], ontem_as())
    acao(cliente, s["id"], "realizada")
    return cliente.get("/api/cobrancas").json()[0]


def test_webhook_confirma_pagamento_uma_vez_so(cliente, db):
    cobranca = _cobranca_pendente(cliente)
    txid = db.get(Cobranca, cobranca["id"]).txid
    corpo = evento_pagamento(txid, 18000)
    with novo_cliente() as provedor:
        r1 = provedor.post("/api/webhooks/pix", content=corpo, headers=cabecalhos_assinados(corpo))
        r2 = provedor.post("/api/webhooks/pix", content=corpo, headers=cabecalhos_assinados(corpo))
    assert r1.json() == {"resultado": "paga"}
    assert r2.json() == {"resultado": "duplicado"}
    assert cliente.get("/api/cobrancas?situacao=pagas").json()[0]["id"] == cobranca["id"]


def test_webhook_sem_assinatura_valida_e_recusado(cliente, db):
    cobranca = _cobranca_pendente(cliente)
    corpo = evento_pagamento(db.get(Cobranca, cobranca["id"]).txid, 18000)
    with novo_cliente() as atacante:
        assert atacante.post("/api/webhooks/pix", content=corpo).status_code == 401
        falsos = cabecalhos_assinados(corpo, segredo="chute")
        assert atacante.post("/api/webhooks/pix", content=corpo, headers=falsos).status_code == 401
    assert cliente.get("/api/cobrancas?situacao=pendentes").json()


def test_webhook_corpo_invalido(cliente):
    corpo = json.dumps({"sem": "campos"}).encode()
    with novo_cliente() as provedor:
        assert provedor.post("/api/webhooks/pix", content=corpo, headers=cabecalhos_assinados(corpo)).status_code == 400


def test_simular_pagamento(cliente):
    cobranca = _cobranca_pendente(cliente)
    r = cliente.post(f"/api/cobrancas/{cobranca['id']}/simular-pagamento")
    assert r.json()["status"] == "paga"
    assert cliente.post(f"/api/cobrancas/{cobranca['id']}/simular-pagamento").status_code == 409


# --- Rotina: mensalidades e lembretes ---------------------------------------


def test_rotina_gera_mensalidade_e_lembretes_sem_duplicar(cliente, db):
    hoje = hoje_local()
    criar_paciente(cliente, modelo="mensal", valor_mensal_centavos=64000, dia_vencimento=hoje.day)
    assert executar_rotina(db, hoje) == {"mensalidades": 1, "lembretes": 1}
    assert executar_rotina(db, hoje) == {"mensalidades": 0, "lembretes": 0}
    [m] = db.scalars(select(Mensagem)).all()
    assert m.tipo == "no_dia" and "R$ 640,00" in m.texto and "/p/" in m.texto
    # Três dias depois, ainda sem pagar: lembrete de atraso.
    assert executar_rotina(db, hoje + timedelta(days=3))["lembretes"] == 1
    assert len(cliente.get("/api/mensagens").json()) == 2


def test_rotina_externa_exige_segredo():
    with novo_cliente() as c:
        assert c.post("/api/rotina/externa").status_code == 401
        assert c.post("/api/rotina/externa", headers={"x-segredo-rotina": "rotina-de-teste"}).status_code == 200


# --- Fechamento ---------------------------------------------------------------


def test_fechamento_do_mes_recibos_e_csv(cliente):
    cobranca = _cobranca_pendente(cliente)
    cliente.post(f"/api/cobrancas/{cobranca['id']}/pago-manual")
    mes = f"{hoje_local():%Y-%m}"
    f = cliente.get(f"/api/fechamento?mes={mes}").json()
    assert (f["total_recebido"], f["recibos_pendentes"]) == (18000, 1)
    assert f["itens"][0]["cpf"] == CPF
    cliente.post("/api/fechamento/recibos", json={"cobranca_ids": [cobranca["id"]]})
    assert cliente.get(f"/api/fechamento?mes={mes}").json()["recibos_pendentes"] == 0
    csv = cliente.get(f"/api/fechamento.csv?mes={mes}")
    assert csv.headers["content-type"].startswith("text/csv")
    assert "529.982.247-25" in csv.text and "180,00" in csv.text
    assert cliente.get("/api/fechamento?mes=2027-13").status_code == 422


def test_painel(cliente):
    cobranca = _cobranca_pendente(cliente)
    cliente.post(f"/api/cobrancas/{cobranca['id']}/simular-pagamento")
    painel = cliente.get("/api/painel").json()
    assert painel["recebido_mes"] == 18000
    assert len(painel["receita_meses"]) == 6


# --- Portal do paciente ---------------------------------------------------------


def _token(cliente, paciente_id):
    return cliente.get(f"/api/pacientes/{paciente_id}/link").json()["link"].rsplit("/", 1)[1]


def test_portal_mostra_so_o_paciente_dono_do_link(cliente):
    p = criar_paciente(cliente)
    [s] = agendar(cliente, p["id"], ontem_as())
    acao(cliente, s["id"], "realizada")
    token = _token(cliente, p["id"])
    with novo_cliente() as paciente:
        portal = paciente.get(f"/api/portal/{token}").json()
        assert portal["paciente"] == "Marina" and portal["total_em_aberto"] == 18000
        cobranca_id = portal["em_aberto"][0]["id"]
        assert paciente.get(f"/api/portal/{token}/cobrancas/{cobranca_id}/qr.svg").status_code == 200
        assert paciente.get("/api/portal/" + "x" * 43).status_code == 404
    # Trocar o link desativa o antigo.
    cliente.post(f"/api/pacientes/{p['id']}/link")
    with novo_cliente() as paciente:
        assert paciente.get(f"/api/portal/{token}").status_code == 404


def test_paciente_desmarca_em_cima_da_hora_vira_falta_cobrada(cliente):
    p = criar_paciente(cliente)
    em_breve = agora_local().replace(second=0, microsecond=0) + timedelta(hours=3)
    com_folga = em_breve + timedelta(days=3)
    [perto] = agendar(cliente, p["id"], em_breve)
    [longe] = agendar(cliente, p["id"], com_folga)
    token = _token(cliente, p["id"])
    with novo_cliente() as paciente:
        sessoes = {s["id"]: s for s in paciente.get(f"/api/portal/{token}").json()["sessoes"]}
        assert sessoes[perto["id"]]["cancelar_vira_falta"] is True
        assert sessoes[longe["id"]]["cancelar_vira_falta"] is False
        assert paciente.post(f"/api/portal/{token}/sessoes/{perto['id']}/cancelar").json()["status"] == "falta"
        assert paciente.post(f"/api/portal/{token}/sessoes/{longe['id']}/cancelar").json()["status"] == "cancelada"
    [cobranca] = cliente.get("/api/cobrancas").json()
    assert cobranca["descricao"].startswith("Falta")


# --- Demo e LGPD --------------------------------------------------------------


def test_demo_cria_conta_com_dados():
    with novo_cliente() as c:
        assert c.post("/api/demo").status_code == 201
        assert c.get("/api/auth/eu").json()["demo"] is True
        assert len(c.get("/api/pacientes").json()) == 7
        painel = c.get("/api/painel").json()
        assert painel["recebido_mes"] + painel["a_receber"] > 0
        mes_passado = (hoje_local().replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
        assert c.get(f"/api/fechamento?mes={mes_passado}").json()["quantidade"] > 0


def test_apagar_paciente_apaga_historico(cliente, db):
    cobranca = _cobranca_pendente(cliente)
    assert cliente.delete(f"/api/pacientes/{cobranca['paciente_id']}").status_code == 204
    assert db.scalars(select(Cobranca)).all() == []


def test_vencimento_data(cliente):
    p = criar_paciente(cliente)
    r = cliente.post(
        "/api/cobrancas",
        json={"paciente_id": p["id"], "descricao": "Avaliação", "valor_centavos": 25000, "vencimento": date.today().isoformat()},
    )
    assert r.status_code == 201 and r.json()["referencia"] == "avulsa:1"


def test_sem_cpf_nao_marca_recibo(cliente):
    p = criar_paciente(cliente, cpf="", nome="Sem Documento")
    [s] = agendar(cliente, p["id"], ontem_as())
    cobranca_id = acao(cliente, s["id"], "realizada").json()["cobranca_id"]
    cliente.post(f"/api/cobrancas/{cobranca_id}/pago-manual")
    r = cliente.post("/api/fechamento/recibos", json={"cobranca_ids": [cobranca_id]})
    assert r.json() == {"atualizadas": 0}
    f = cliente.get(f"/api/fechamento?mes={hoje_local():%Y-%m}").json()
    assert f["sem_cpf"] == 1 and f["recibos_pendentes"] == 1
