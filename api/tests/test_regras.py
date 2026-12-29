from datetime import date, datetime

from app import regras
from app.regras import StatusSessao, TipoLembrete


def test_cancelamento_com_antecedencia_e_cancelamento():
    inicio = datetime(2027, 3, 10, 14, 0)
    assert regras.status_do_cancelamento(inicio, datetime(2027, 3, 9, 13, 0), 24) == StatusSessao.CANCELADA
    assert regras.status_do_cancelamento(inicio, datetime(2027, 3, 9, 14, 0), 24) == StatusSessao.CANCELADA


def test_cancelamento_em_cima_da_hora_vira_falta():
    inicio = datetime(2027, 3, 10, 14, 0)
    assert regras.status_do_cancelamento(inicio, datetime(2027, 3, 9, 15, 0), 24) == StatusSessao.FALTA


def test_o_que_e_cobravel():
    assert regras.sessao_e_cobravel(StatusSessao.REALIZADA, abonada=False, cobra_falta=False)
    assert regras.sessao_e_cobravel(StatusSessao.FALTA, abonada=False, cobra_falta=True)
    assert not regras.sessao_e_cobravel(StatusSessao.FALTA, abonada=True, cobra_falta=True)
    assert not regras.sessao_e_cobravel(StatusSessao.FALTA, abonada=False, cobra_falta=False)
    assert not regras.sessao_e_cobravel(StatusSessao.CANCELADA, abonada=False, cobra_falta=True)
    assert not regras.sessao_e_cobravel(StatusSessao.AGENDADA, abonada=False, cobra_falta=True)


def test_dia_31_em_fevereiro_vira_ultimo_dia():
    assert regras.data_no_mes(2027, 2, 31) == date(2027, 2, 28)
    assert regras.data_no_mes(2028, 2, 31) == date(2028, 2, 29)


def test_prazo_carne_leao_e_ultimo_dia_util_do_mes_seguinte():
    # Janeiro/2027 -> fevereiro termina num domingo (28): prazo na sexta 26.
    assert regras.prazo_carne_leao(2027, 1) == date(2027, 2, 26)
    # Dezembro vira janeiro do ano seguinte.
    assert regras.prazo_carne_leao(2026, 12) == date(2027, 1, 29)


def test_ler_mes():
    assert regras.ler_mes("2027-01") == (2027, 1)
    for invalido in ("2027-13", "abc", "2027", "1999-01"):
        try:
            regras.ler_mes(invalido)
        except ValueError:
            continue
        raise AssertionError(invalido)


def test_mensalidade_e_gerada_alguns_dias_antes():
    assert not regras.deve_gerar_mensal(date(2027, 3, 4), 10)
    assert regras.deve_gerar_mensal(date(2027, 3, 5), 10)
    assert regras.deve_gerar_mensal(date(2027, 3, 20), 10)


def test_regua_de_lembretes():
    venc = date(2027, 3, 10)
    assert regras.lembrete_devido(date(2027, 3, 7), venc, 2) is None
    assert regras.lembrete_devido(date(2027, 3, 8), venc, 2) == TipoLembrete.ANTES
    assert regras.lembrete_devido(date(2027, 3, 9), venc, 2) == TipoLembrete.ANTES
    assert regras.lembrete_devido(venc, venc, 2) == TipoLembrete.NO_DIA
    assert regras.lembrete_devido(date(2027, 3, 12), venc, 2) is None
    assert regras.lembrete_devido(date(2027, 3, 13), venc, 2) == TipoLembrete.ATRASO
    assert regras.lembrete_devido(date(2027, 3, 9), venc, 0) is None


def test_pacote():
    assert regras.saldo_pacote(4, 3) == 1
    assert regras.precisa_novo_pacote(1, False)
    assert not regras.precisa_novo_pacote(1, True)
    assert not regras.precisa_novo_pacote(2, False)


def test_formatar_reais():
    assert regras.formatar_reais(0) == "R$ 0,00"
    assert regras.formatar_reais(18000) == "R$ 180,00"
    assert regras.formatar_reais(123456789) == "R$ 1.234.567,89"
    assert regras.formatar_reais(-550) == "-R$ 5,50"


def test_mensagem_com_campo_desconhecido_nao_quebra():
    texto = regras.montar_mensagem("Oi {nome}, {inexistente}", nome="Ana")
    assert texto == "Oi Ana, {inexistente}"
    assert "Bia" in regras.montar_mensagem("", nome="Bia", valor="R$ 1,00", descricao="x", vencimento="hoje", link="l")


def test_cpf():
    assert regras.cpf_valido("529.982.247-25")
    assert not regras.cpf_valido("529.982.247-24")
    assert not regras.cpf_valido("111.111.111-11")
    assert not regras.cpf_valido("123")
    assert regras.formatar_cpf("52998224725") == "529.982.247-25"
    assert regras.mascarar_cpf("52998224725") == "***.***.*47-25"


def test_resumo_do_fechamento():
    pagamentos = [
        regras.Pagamento(1, "A", 18000, date(2027, 1, 5), True),
        regras.Pagamento(2, "B", 15000, date(2027, 1, 20), False),
        regras.Pagamento(3, "C", 99900, date(2027, 2, 1), False),
    ]
    r = regras.resumir_fechamento(pagamentos, 2027, 1)
    assert (r.total_recebido, r.quantidade, r.recibos_pendentes, r.valor_sem_recibo) == (33000, 2, 1, 15000)
