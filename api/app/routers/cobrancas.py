"""Cobranças, Pix e o webhook de confirmação de pagamento."""

from __future__ import annotations

import time
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import select

from app.config import get_settings
from app.deps import Db, Prof, buscar_do_profissional
from app.models import Cobranca, Paciente
from app.pix import assinar, assinatura_valida, evento_pagamento, qr_svg
from app.regras import StatusCobranca
from app.saidas import cobranca_atrasada, cobranca_saida
from app.schemas import CobrancaManual, CobrancaSaida
from app.servicos import ConflitoError, cancelar_cobranca, criar_cobranca, marcar_paga, processar_evento_pagamento

router = APIRouter(tags=["cobrancas"])


@router.get("/api/cobrancas", response_model=list[CobrancaSaida])
def listar(
    prof: Prof,
    db: Db,
    situacao: Literal["todas", "pendentes", "atrasadas", "pagas"] = "todas",
    paciente_id: int | None = None,
) -> list[CobrancaSaida]:
    consulta = select(Cobranca).where(Cobranca.profissional_id == prof.id, Cobranca.status != StatusCobranca.CANCELADA)
    if paciente_id is not None:
        consulta = consulta.where(Cobranca.paciente_id == paciente_id)
    if situacao in ("pendentes", "atrasadas"):
        consulta = consulta.where(Cobranca.status == StatusCobranca.PENDENTE)
    elif situacao == "pagas":
        consulta = consulta.where(Cobranca.status == StatusCobranca.PAGA)
    cobrancas = db.scalars(consulta.order_by(Cobranca.vencimento.desc(), Cobranca.id.desc()).limit(500)).all()
    if situacao == "atrasadas":
        cobrancas = [c for c in cobrancas if cobranca_atrasada(c)]
    return [cobranca_saida(c) for c in cobrancas]


@router.post("/api/cobrancas", response_model=CobrancaSaida, status_code=201)
def criar_manual(dados: CobrancaManual, prof: Prof, db: Db) -> CobrancaSaida:
    paciente = buscar_do_profissional(db, Paciente, dados.paciente_id, prof)
    numero = len([c for c in paciente.cobrancas if c.referencia.startswith("avulsa:")]) + 1
    c = criar_cobranca(
        db,
        prof,
        paciente,
        referencia=f"avulsa:{numero}",
        descricao=dados.descricao,
        valor_centavos=dados.valor_centavos,
        vencimento=dados.vencimento,
    )
    db.commit()
    return cobranca_saida(c)


@router.post("/api/cobrancas/{cobranca_id}/pago-manual", response_model=CobrancaSaida)
def pago_manual(cobranca_id: int, prof: Prof, db: Db) -> CobrancaSaida:
    """Paciente pagou em dinheiro ou transferência fora do sistema."""
    c = buscar_do_profissional(db, Cobranca, cobranca_id, prof)
    if c.status != StatusCobranca.PENDENTE:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esta cobrança não está pendente.")
    marcar_paga(c)
    db.commit()
    return cobranca_saida(c)


@router.post("/api/cobrancas/{cobranca_id}/cancelar", response_model=CobrancaSaida)
def cancelar(cobranca_id: int, prof: Prof, db: Db) -> CobrancaSaida:
    c = buscar_do_profissional(db, Cobranca, cobranca_id, prof)
    try:
        cancelar_cobranca(db, c)
    except ConflitoError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc
    db.commit()
    return cobranca_saida(c)


@router.get("/api/cobrancas/{cobranca_id}/qr.svg")
def qr(cobranca_id: int, prof: Prof, db: Db) -> Response:
    c = buscar_do_profissional(db, Cobranca, cobranca_id, prof)
    if c.status != StatusCobranca.PENDENTE:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cobrança sem Pix em aberto.")
    return Response(qr_svg(c.pix_copia_e_cola), media_type="image/svg+xml", headers={"Cache-Control": "private, max-age=300"})


@router.post("/api/cobrancas/{cobranca_id}/simular-pagamento", response_model=CobrancaSaida)
def simular_pagamento(cobranca_id: int, prof: Prof, db: Db) -> CobrancaSaida:
    """Só com o provedor simulado: faz o mesmo caminho de um pagamento real,
    montando um aviso assinado e entregando ao processador do webhook."""
    if get_settings().provedor_pix != "simulado":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Não disponível.")
    c = buscar_do_profissional(db, Cobranca, cobranca_id, prof)
    if c.status != StatusCobranca.PENDENTE:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esta cobrança não está pendente.")
    processar_evento_pagamento(db, evento_pagamento(c.txid, c.valor_centavos))
    db.refresh(c)
    return cobranca_saida(c)


@router.post("/api/webhooks/pix", status_code=200)
async def webhook_pix(request: Request, db: Db) -> dict[str, str]:
    """Aviso do provedor de pagamento. Sem login: a segurança vem da
    assinatura HMAC no cabeçalho, que só quem tem o segredo consegue gerar."""
    corpo = await request.body()
    if len(corpo) > 10_000:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Corpo grande demais.")
    if not assinatura_valida(
        get_settings().segredo_webhook,
        request.headers.get("x-fechamento-timestamp"),
        request.headers.get("x-fechamento-assinatura"),
        corpo,
    ):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Assinatura inválida.")
    try:
        resultado = processar_evento_pagamento(db, corpo)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
    return {"resultado": resultado}


def cabecalhos_assinados(corpo: bytes, segredo: str | None = None) -> dict[str, str]:
    """Usado pelos testes e pela documentação para montar um aviso válido."""
    ts = int(time.time())
    return {
        "x-fechamento-timestamp": str(ts),
        "x-fechamento-assinatura": assinar(segredo or get_settings().segredo_webhook, ts, corpo),
        "content-type": "application/json",
    }
