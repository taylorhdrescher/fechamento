"""Portal do paciente: acesso só pelo link secreto, sem login."""

from __future__ import annotations

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Response, status
from sqlalchemy import select

from app.deps import Db
from app.models import Cobranca, Paciente, Profissional, Sessao
from app.pix import qr_svg
from app.regras import StatusCobranca, StatusSessao
from app.saidas import cobranca_atrasada
from app.schemas import Portal, PortalCobranca, PortalSessao
from app.security import hash_token
from app.servicos import agora_local, aplicar_acao_sessao

router = APIRouter(prefix="/api/portal", tags=["portal"])

Token = Annotated[str, Path(min_length=20, max_length=80)]


def _paciente(db: Db, token: str) -> Paciente:
    p = db.scalar(select(Paciente).where(Paciente.portal_token_hash == hash_token(token)))
    if p is None or not p.ativo:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Link inválido ou desativado.")
    return p


def _cobranca_portal(c: Cobranca) -> PortalCobranca:
    return PortalCobranca(
        id=c.id,
        descricao=c.descricao,
        valor_centavos=c.valor_centavos,
        vencimento=c.vencimento,
        status=c.status,
        atrasada=cobranca_atrasada(c),
        pix_copia_e_cola=c.pix_copia_e_cola if c.status == StatusCobranca.PENDENTE else "",
        pago_em=c.pago_em,
    )


@router.get("/{token}", response_model=Portal)
def ver(token: Token, db: Db, response: Response) -> Portal:
    response.headers["Cache-Control"] = "no-store"
    p = _paciente(db, token)
    prof = db.get(Profissional, p.profissional_id)
    agora = agora_local()
    futuras = sorted((s for s in p.sessoes if s.status == StatusSessao.AGENDADA and s.inicio >= agora), key=lambda s: s.inicio)[:8]
    limite = timedelta(hours=prof.antecedencia_cancelamento_horas)
    cobrancas = [c for c in p.cobrancas if c.status != StatusCobranca.CANCELADA]
    em_aberto = sorted((c for c in cobrancas if c.status == StatusCobranca.PENDENTE), key=lambda c: c.vencimento)
    pagas = sorted((c for c in cobrancas if c.status == StatusCobranca.PAGA), key=lambda c: c.pago_em, reverse=True)[:12]
    return Portal(
        paciente=p.nome.split()[0],
        profissional=prof.nome,
        profissao=prof.profissao,
        registro=prof.registro,
        antecedencia_cancelamento_horas=prof.antecedencia_cancelamento_horas,
        cobra_falta=prof.cobra_falta,
        sessoes=[
            PortalSessao(
                id=s.id,
                inicio=s.inicio,
                duracao_min=s.duracao_min,
                status=s.status,
                pode_cancelar=True,
                cancelar_vira_falta=prof.cobra_falta and (s.inicio - agora) < limite,
            )
            for s in futuras
        ],
        em_aberto=[_cobranca_portal(c) for c in em_aberto],
        pagas=[_cobranca_portal(c) for c in pagas],
        total_em_aberto=sum(c.valor_centavos for c in em_aberto),
    )


@router.get("/{token}/cobrancas/{cobranca_id}/qr.svg")
def qr(token: Token, cobranca_id: int, db: Db) -> Response:
    p = _paciente(db, token)
    c = db.get(Cobranca, cobranca_id)
    if c is None or c.paciente_id != p.id or c.status != StatusCobranca.PENDENTE:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Cobrança não encontrada.")
    return Response(qr_svg(c.pix_copia_e_cola), media_type="image/svg+xml", headers={"Cache-Control": "no-store"})


@router.post("/{token}/sessoes/{sessao_id}/cancelar", response_model=PortalSessao)
def cancelar(token: Token, sessao_id: int, db: Db) -> PortalSessao:
    """O paciente desmarca. A política do profissional decide se vira falta."""
    p = _paciente(db, token)
    s = db.get(Sessao, sessao_id)
    if s is None or s.paciente_id != p.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sessão não encontrada.")
    if s.status != StatusSessao.AGENDADA or s.inicio < agora_local():
        raise HTTPException(status.HTTP_409_CONFLICT, "Esta sessão não pode mais ser desmarcada por aqui.")
    prof = db.get(Profissional, p.profissional_id)
    aplicar_acao_sessao(db, prof, s, "cancelar")
    db.commit()
    return PortalSessao(
        id=s.id, inicio=s.inicio, duracao_min=s.duracao_min, status=s.status, pode_cancelar=False, cancelar_vira_falta=False
    )
