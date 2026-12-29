"""Conta de demonstração com dados fictícios, para testar sem cadastro.

Nomes e CPFs são inventados (os CPFs são gerados com dígito verificador
válido, mas aleatórios). A conta some sozinha depois de 2 dias.
"""

from __future__ import annotations

import random
import secrets
from datetime import UTC, datetime, time, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import Paciente, Profissional, Sessao, agora_utc
from app.regras import Modelo
from app.security import cifrar, gerar_hash_senha, hash_token, novo_token
from app.servicos import aplicar_acao_sessao, gerar_lembretes, hoje_local, marcar_paga, verificar_pacote

PACIENTES = [
    ("Marina Albuquerque", Modelo.POR_SESSAO, 180_00, 0, (0, 9)),
    ("Rafael Nogueira", Modelo.MENSAL, 0, 640_00, (1, 18)),
    ("Juliana Tavares", Modelo.PACOTE, 160_00, 0, (2, 10)),
    ("Bruno Esteves", Modelo.POR_SESSAO, 150_00, 0, (3, 19)),
    ("Camila Rezende", Modelo.POR_SESSAO, 200_00, 0, (1, 8)),
    ("Lucas Ferraz", Modelo.MENSAL, 0, 720_00, (4, 14)),
    ("Helena Prado", Modelo.PACOTE, 170_00, 0, (2, 16)),
]


def cpf_ficticio(rng: random.Random) -> str:
    base = [rng.randint(0, 9) for _ in range(9)]
    for tamanho in (9, 10):
        soma = sum(d * (tamanho + 1 - i) for i, d in enumerate(base[:tamanho]))
        base.append((soma * 10) % 11 % 10)
    return "".join(map(str, base))


def criar_demo(db: Session) -> Profissional:
    rng = random.Random()
    hoje = hoje_local()
    prof = Profissional(
        nome="Dra. Ana Lima",
        email=f"demo-{secrets.token_hex(6)}@demo.fechamento.invalid",
        senha_hash=gerar_hash_senha(secrets.token_urlsafe(24)),  # ninguém sabe a senha
        profissao="Psicóloga",
        registro="CRP 06/000000",
        chave_pix="demo@fechamento.invalid",
        cidade="Sao Paulo",
        demo=True,
    )
    db.add(prof)
    db.flush()

    for indice, (nome, modelo, valor_sessao, valor_mensal, (dia_semana, hora)) in enumerate(PACIENTES):
        token = novo_token()
        cpf = cpf_ficticio(rng) if indice != 3 else ""  # um sem CPF, para o alerta aparecer
        primeiro = nome.split()[0].lower()
        p = Paciente(
            profissional_id=prof.id,
            nome=nome,
            email=f"{primeiro}@exemplo.invalid" if indice % 2 == 0 else "",
            telefone=f"1199{rng.randint(1000000, 9999999)}",
            cpf_cifrado=cifrar(cpf),
            cpf_final=cpf[-4:],
            modelo=modelo,
            valor_sessao_centavos=valor_sessao,
            valor_mensal_centavos=valor_mensal,
            dia_vencimento=10,
            sessoes_por_pacote=4,
            portal_token_hash=hash_token(token),
            portal_token_cifrado=cifrar(token),
        )
        db.add(p)
        db.flush()

        # 24 semanas para trás e 3 para frente, uma sessão por semana.
        segunda = hoje - timedelta(days=hoje.weekday())
        if modelo == Modelo.PACOTE:
            verificar_pacote(db, prof, p, hoje=segunda - timedelta(weeks=25))
        for semana in range(-24, 4):
            dia = segunda + timedelta(weeks=semana, days=dia_semana)
            inicio = datetime.combine(dia, time(hora, 0))
            s = Sessao(profissional_id=prof.id, paciente_id=p.id, inicio=inicio, duracao_min=50)
            db.add(s)
            db.flush()
            if dia >= hoje:
                continue
            sorteio = rng.random()
            if sorteio < 0.08:
                aplicar_acao_sessao(db, prof, s, "cancelar", quando=inicio - timedelta(days=2), hoje=dia)
            elif sorteio < 0.16:
                aplicar_acao_sessao(db, prof, s, "falta", hoje=dia)
            elif semana == -1 and indice == 4:
                continue  # sessão da semana passada sem registro (aparece no painel)
            else:
                aplicar_acao_sessao(db, prof, s, "realizada", hoje=dia)
            if modelo == Modelo.PACOTE:
                # O paciente paga o pacote em dia; o próximo é cobrado quando sobra 1 sessão.
                db.flush()
                db.refresh(p)
                for c in p.cobrancas:
                    if c.status == "pendente" and c.vencimento <= dia and dia < hoje - timedelta(days=3):
                        marcar_paga(c, quando=datetime.combine(c.vencimento, time(12, 0)))
                db.flush()
                verificar_pacote(db, prof, p, hoje=dia)
        db.flush()
        db.refresh(p)

        # Mensalidades dos meses passados e do atual.
        if modelo == Modelo.MENSAL:
            from app.regras import data_no_mes
            from app.servicos import criar_cobranca

            for atras in (5, 4, 3, 2, 1, 0):
                ano, mes = hoje.year, hoje.month - atras
                while mes < 1:
                    ano, mes = ano - 1, mes + 12
                criar_cobranca(
                    db,
                    prof,
                    p,
                    referencia=f"mensal:{ano:04d}-{mes:02d}",
                    descricao=f"Mensalidade {mes:02d}/{ano}",
                    valor_centavos=valor_mensal,
                    vencimento=data_no_mes(ano, mes, 10),
                )
        verificar_pacote(db, prof, p)
        db.flush()

    # Paga a maior parte do que venceu; deixa alguns atrasados e o mês atual aberto.
    db.flush()
    for p in db.scalars(select(Paciente).where(Paciente.profissional_id == prof.id)):
        for c in sorted(p.cobrancas, key=lambda c: c.vencimento):
            if c.status != "pendente":
                continue
            atrasado_de_proposito = p.nome.startswith("Bruno") and c.vencimento >= hoje - timedelta(days=20)
            if c.vencimento < hoje - timedelta(days=2) and not atrasado_de_proposito:
                pago = datetime.combine(c.vencimento - timedelta(days=rng.randint(0, 2)), time(rng.randint(9, 20), rng.randint(0, 59)))
                marcar_paga(c, quando=pago.replace(tzinfo=None) + timedelta(hours=3))
            elif c.vencimento < hoje and rng.random() < 0.4 and not atrasado_de_proposito:
                marcar_paga(c, quando=agora_utc() - timedelta(hours=rng.randint(1, 30)))
        db.flush()
        db.refresh(p)
        for _ in range(2):
            verificar_pacote(db, prof, p)
            db.flush()

    # Recibos: mês retrasado todo emitido, mês passado pela metade.
    from app.models import Cobranca

    inicio_mes = datetime.combine(hoje.replace(day=1), time.min)
    for c in db.scalars(select(Cobranca).where(Cobranca.profissional_id == prof.id, Cobranca.status == "paga")):
        if c.pago_em < inicio_mes - timedelta(days=31) or (c.pago_em < inicio_mes and c.id % 2 == 0):
            c.recibo_emitido_em = agora_utc()

    gerar_lembretes(db, hoje)
    db.commit()
    return prof


def apagar_demos_antigas(db: Session) -> int:
    limite = datetime.now(UTC).replace(tzinfo=None) - timedelta(days=2)
    ids = db.scalars(select(Profissional.id).where(Profissional.demo.is_(True), Profissional.criado_em < limite)).all()
    if ids:
        db.execute(delete(Profissional).where(Profissional.id.in_(ids)))
        db.commit()
    return len(ids)
