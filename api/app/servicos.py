"""Operações que juntam as regras (regras.py) com o banco.

As rotas chamam estas funções; elas não sabem nada de HTTP. Assim a mesma
lógica serve para a API, para a rotina agendada e para os testes.
"""

from __future__ import annotations

import json
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import regras
from app.config import get_settings
from app.models import Cobranca, EventoWebhook, Mensagem, Paciente, Profissional, Sessao, agora_utc
from app.pix import ProvedorPix, ProvedorSimulado
from app.regras import Modelo, StatusCobranca, StatusSessao
from app.security import decifrar


class ConflitoError(Exception):
    """Operação que contradiz o estado atual (ex.: mexer em sessão já paga)."""


# ---------------------------------------------------------------------------
# Tempo
# ---------------------------------------------------------------------------


def fuso() -> ZoneInfo:
    return ZoneInfo(get_settings().fuso)


def agora_local() -> datetime:
    return datetime.now(fuso()).replace(tzinfo=None)


def hoje_local() -> date:
    return agora_local().date()


def utc_para_local(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC).astimezone(fuso()).replace(tzinfo=None)


def provedor() -> ProvedorPix:
    # Hoje só existe o simulado. Um adaptador real (Asaas, Efí) entraria aqui.
    return ProvedorSimulado()


def link_portal(paciente: Paciente) -> str:
    return f"{get_settings().url_site.rstrip('/')}/p/{decifrar(paciente.portal_token_cifrado)}"


# ---------------------------------------------------------------------------
# Cobranças
# ---------------------------------------------------------------------------


def criar_cobranca(
    db: Session,
    prof: Profissional,
    paciente: Paciente,
    *,
    referencia: str,
    descricao: str,
    valor_centavos: int,
    vencimento: date,
    sessoes_incluidas: int = 0,
) -> Cobranca:
    """Cria a cobrança com o Pix. Se já existir uma cancelada com a mesma
    referência (ex.: sessão desmarcada e marcada de novo), ela é reativada."""
    existente = db.scalar(select(Cobranca).where(Cobranca.paciente_id == paciente.id, Cobranca.referencia == referencia))
    if existente and existente.status != StatusCobranca.CANCELADA:
        return existente

    pix = provedor().criar_cobranca(chave=prof.chave_pix or prof.email, nome=prof.nome, cidade=prof.cidade, valor_centavos=valor_centavos)
    cobranca = existente or Cobranca(profissional_id=prof.id, paciente_id=paciente.id, referencia=referencia)
    cobranca.descricao = descricao
    cobranca.valor_centavos = valor_centavos
    cobranca.vencimento = vencimento
    cobranca.sessoes_incluidas = sessoes_incluidas
    cobranca.status = StatusCobranca.PENDENTE
    cobranca.txid = pix.txid
    cobranca.pix_copia_e_cola = pix.copia_e_cola
    cobranca.provedor = provedor().nome
    if existente is None:
        db.add(cobranca)
    db.flush()
    return cobranca


def cancelar_cobranca(db: Session, cobranca: Cobranca) -> None:
    if cobranca.status == StatusCobranca.PAGA:
        raise ConflitoError("Esta cobrança já foi paga e não pode ser cancelada.")
    cobranca.status = StatusCobranca.CANCELADA
    for sessao in db.scalars(select(Sessao).where(Sessao.cobranca_id == cobranca.id)):
        sessao.cobranca_id = None


def marcar_paga(cobranca: Cobranca, valor_centavos: int | None = None, quando: datetime | None = None) -> None:
    cobranca.status = StatusCobranca.PAGA
    cobranca.pago_em = quando or agora_utc()
    cobranca.valor_pago_centavos = cobranca.valor_centavos if valor_centavos is None else valor_centavos


# ---------------------------------------------------------------------------
# Sessões
# ---------------------------------------------------------------------------


def _cobravel(prof: Profissional, sessao: Sessao) -> bool:
    return regras.sessao_e_cobravel(StatusSessao(sessao.status), abonada=sessao.abonada, cobra_falta=prof.cobra_falta)


def aplicar_acao_sessao(
    db: Session, prof: Profissional, sessao: Sessao, acao: str, quando: datetime | None = None, hoje: date | None = None
) -> None:
    """Muda o status da sessão e acerta a cobrança ligada a ela.

    `hoje` é a data de referência do vencimento (padrão: hoje de verdade).
    Marcar hoje uma sessão antiga dá prazo a partir de hoje, não do passado.
    """
    cobranca = db.get(Cobranca, sessao.cobranca_id) if sessao.cobranca_id else None
    if cobranca and cobranca.status == StatusCobranca.PAGA and acao in {"cancelar", "reabrir", "abonar"}:
        raise ConflitoError("A cobrança desta sessão já foi paga. Faça um ajuste manual se precisar.")

    if acao == "realizada":
        sessao.status = StatusSessao.REALIZADA
        sessao.cancelada_em = None
    elif acao == "falta":
        sessao.status = StatusSessao.FALTA
    elif acao == "cancelar":
        quando = quando or agora_local()
        sessao.cancelada_em = quando
        sessao.status = regras.status_do_cancelamento(sessao.inicio, quando, prof.antecedencia_cancelamento_horas)
    elif acao == "reabrir":
        sessao.status = StatusSessao.AGENDADA
        sessao.cancelada_em = None
        sessao.abonada = False
    elif acao == "abonar":
        sessao.abonada = True
    elif acao == "desabonar":
        sessao.abonada = False
    else:
        raise ValueError(f"Ação desconhecida: {acao}")

    sincronizar_cobranca_da_sessao(db, prof, sessao, hoje)


def sincronizar_cobranca_da_sessao(db: Session, prof: Profissional, sessao: Sessao, hoje: date | None = None) -> None:
    paciente = sessao.paciente
    if paciente.modelo == Modelo.POR_SESSAO:
        cobranca = db.get(Cobranca, sessao.cobranca_id) if sessao.cobranca_id else None
        if _cobravel(prof, sessao):
            if cobranca is None or cobranca.status == StatusCobranca.CANCELADA:
                tipo = "Sessão" if sessao.status == StatusSessao.REALIZADA else "Falta"
                nova = criar_cobranca(
                    db,
                    prof,
                    paciente,
                    referencia=f"sessao:{sessao.id}",
                    descricao=f"{tipo} de {sessao.inicio:%d/%m} às {sessao.inicio:%H:%M}",
                    valor_centavos=paciente.valor_sessao_centavos,
                    vencimento=max(sessao.inicio.date(), hoje or hoje_local()) + timedelta(days=prof.prazo_pagamento_dias),
                )
                sessao.cobranca_id = nova.id
        elif cobranca and cobranca.status == StatusCobranca.PENDENTE:
            cancelar_cobranca(db, cobranca)
            sessao.cobranca_id = None
    elif paciente.modelo == Modelo.PACOTE:
        db.flush()
        verificar_pacote(db, prof, paciente, hoje)


# ---------------------------------------------------------------------------
# Pacotes
# ---------------------------------------------------------------------------


def saldo_do_pacote(db: Session, prof: Profissional, paciente: Paciente) -> tuple[int, bool]:
    pacotes = db.scalars(
        select(Cobranca).where(
            Cobranca.paciente_id == paciente.id,
            Cobranca.referencia.like("pacote:%"),
            Cobranca.status != StatusCobranca.CANCELADA,
        )
    ).all()
    # Só conta o que já foi pago: saldo negativo = sessões feitas a pagar.
    compradas = sum(c.sessoes_incluidas for c in pacotes if c.status == StatusCobranca.PAGA)
    usadas = sum(1 for s in paciente.sessoes if _cobravel(prof, s))
    em_aberto = any(c.status == StatusCobranca.PENDENTE for c in pacotes)
    return regras.saldo_pacote(compradas, usadas), em_aberto


def verificar_pacote(db: Session, prof: Profissional, paciente: Paciente, hoje: date | None = None) -> Cobranca | None:
    if paciente.modelo != Modelo.PACOTE or not paciente.ativo:
        return None
    saldo, em_aberto = saldo_do_pacote(db, prof, paciente)
    if not regras.precisa_novo_pacote(saldo, em_aberto):
        return None
    numero = (
        db.scalar(
            select(func.count()).select_from(Cobranca).where(Cobranca.paciente_id == paciente.id, Cobranca.referencia.like("pacote:%"))
        )
        or 0
    ) + 1
    qtd = max(1, paciente.sessoes_por_pacote)
    return criar_cobranca(
        db,
        prof,
        paciente,
        referencia=f"pacote:{numero}",
        descricao=f"Pacote {numero} · {qtd} sessões",
        valor_centavos=qtd * paciente.valor_sessao_centavos,
        vencimento=(hoje or hoje_local()) + timedelta(days=prof.prazo_pagamento_dias),
        sessoes_incluidas=qtd,
    )


# ---------------------------------------------------------------------------
# Pagamentos (webhook)
# ---------------------------------------------------------------------------


def processar_evento_pagamento(db: Session, corpo: bytes) -> str:
    """Trata o aviso de pagamento. Devolve o que aconteceu (para log e testes).

    Idempotente: o id do evento é gravado numa tabela com restrição única,
    na MESMA transação que marca a cobrança. Se o aviso chegar duas vezes,
    a segunda gravação falha e nada muda.
    """
    try:
        dados = json.loads(corpo)
        evento_id = str(dados["id"])
        tipo = str(dados["tipo"])
        txid = str(dados.get("txid", ""))
        valor = int(dados.get("valor_centavos", 0))
    except (ValueError, KeyError, TypeError) as exc:
        raise ValueError("Evento em formato inválido.") from exc

    evento = EventoWebhook(evento_id=evento_id, tipo=tipo, txid=txid)
    db.add(evento)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return "duplicado"

    if tipo != "pix.pago":
        evento.resultado = "ignorado"
    else:
        cobranca = db.scalar(select(Cobranca).where(Cobranca.txid == txid))
        if cobranca is None:
            evento.resultado = "desconhecida"
        elif cobranca.status == StatusCobranca.PAGA:
            evento.resultado = "ja_paga"
        else:
            marcar_paga(cobranca, valor)
            evento.resultado = "paga" if valor == cobranca.valor_centavos else "valor_divergente"
    db.commit()
    return evento.resultado


# ---------------------------------------------------------------------------
# Rotina diária: mensalidades + lembretes
# ---------------------------------------------------------------------------


def gerar_mensalidades(db: Session, hoje: date) -> int:
    criadas = 0
    pacientes = db.scalars(select(Paciente).where(Paciente.ativo.is_(True), Paciente.modelo == Modelo.MENSAL)).all()
    for paciente in pacientes:
        if paciente.valor_mensal_centavos <= 0 or not regras.deve_gerar_mensal(hoje, paciente.dia_vencimento):
            continue
        referencia = f"mensal:{regras.referencia_mes(hoje)}"
        if db.scalar(select(Cobranca.id).where(Cobranca.paciente_id == paciente.id, Cobranca.referencia == referencia)):
            continue
        prof = db.get(Profissional, paciente.profissional_id)
        criar_cobranca(
            db,
            prof,
            paciente,
            referencia=referencia,
            descricao=f"Mensalidade {hoje:%m/%Y}",
            valor_centavos=paciente.valor_mensal_centavos,
            vencimento=regras.vencimento_mensal(hoje, paciente.dia_vencimento),
        )
        criadas += 1
    return criadas


def texto_lembrete(prof: Profissional, paciente: Paciente, cobranca: Cobranca) -> str:
    return regras.montar_mensagem(
        prof.mensagem_lembrete,
        nome=paciente.nome.split()[0],
        valor=regras.formatar_reais(cobranca.valor_centavos),
        descricao=cobranca.descricao,
        vencimento=f"{cobranca.vencimento:%d/%m/%Y}",
        link=link_portal(paciente),
        profissional=prof.nome,
    )


def gerar_lembretes(db: Session, hoje: date) -> int:
    criados = 0
    pendentes = db.scalars(select(Cobranca).where(Cobranca.status == StatusCobranca.PENDENTE)).all()
    for cobranca in pendentes:
        prof = db.get(Profissional, cobranca.profissional_id)
        tipo = regras.lembrete_devido(hoje, cobranca.vencimento, prof.lembrete_dias_antes)
        if tipo is None:
            continue
        if db.scalar(select(Mensagem.id).where(Mensagem.cobranca_id == cobranca.id, Mensagem.tipo == tipo)):
            continue
        paciente = cobranca.paciente
        db.add(
            Mensagem(
                profissional_id=prof.id,
                paciente_id=paciente.id,
                cobranca_id=cobranca.id,
                tipo=tipo,
                canal="email" if paciente.email else "whatsapp",
                para=paciente.email or paciente.telefone,
                texto=texto_lembrete(prof, paciente, cobranca),
            )
        )
        criados += 1
    return criados


def executar_rotina(db: Session, hoje: date | None = None) -> dict[str, int]:
    hoje = hoje or hoje_local()
    resultado = {"mensalidades": gerar_mensalidades(db, hoje)}
    db.flush()
    resultado["lembretes"] = gerar_lembretes(db, hoje)
    db.commit()
    return resultado
