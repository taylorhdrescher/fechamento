"""Dependências das rotas: banco, profissional logado e o filtro multi-tenant."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Profissional, SessaoLogin, agora_utc
from app.security import hash_token

COOKIE = "fch_sessao"

Db = Annotated[Session, Depends(get_db)]


def profissional_atual(db: Db, fch_sessao: Annotated[str | None, Cookie()] = None) -> Profissional:
    if not fch_sessao:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Faça login para continuar.")
    sessao = db.scalar(select(SessaoLogin).where(SessaoLogin.token_hash == hash_token(fch_sessao)))
    if sessao is None or sessao.expira_em < agora_utc():
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sua sessão expirou. Entre de novo.")
    prof = db.get(Profissional, sessao.profissional_id)
    if prof is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Conta não encontrada.")
    return prof


Prof = Annotated[Profissional, Depends(profissional_atual)]


def buscar_do_profissional[M](db: Session, modelo: type[M], id_: int, prof: Profissional) -> M:
    """Busca um registro SÓ se ele for do profissional logado.

    Se for de outra conta, responde 404 (e não 403) para nem confirmar que
    o registro existe. É o que impede um profissional de ver dados de outro
    trocando o número na URL.
    """
    obj = db.get(modelo, id_)
    if obj is None or getattr(obj, "profissional_id", None) != prof.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Não encontrado.")
    return obj


def sem_fuso(dt: datetime) -> datetime:
    """Datas de sessão são guardadas no horário local, sem fuso."""
    if dt.tzinfo is None:
        return dt.replace(second=0, microsecond=0)
    from app.servicos import fuso

    return dt.astimezone(fuso()).replace(tzinfo=None, second=0, microsecond=0)
