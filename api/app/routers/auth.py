"""Cadastro, login e configurações do profissional."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Request, Response, status
from sqlalchemy import delete, select

from app.config import get_settings
from app.deps import COOKIE, Db, Prof
from app.models import Profissional, SessaoLogin, agora_utc
from app.schemas import Cadastro, Configuracoes, Login, ProfissionalSaida
from app.security import gerar_hash_senha, hash_token, novo_token, senha_confere

router = APIRouter(prefix="/api/auth", tags=["conta"])

# Limite de tentativas de login: 8 por IP a cada 15 minutos. Fica na memória
# (suficiente para uma instância; com várias, iria para o Redis).
JANELA = 15 * 60
MAX_TENTATIVAS = 8
_tentativas: dict[str, deque[float]] = defaultdict(deque)


def _limitar(chave: str) -> None:
    agora = time.monotonic()
    fila = _tentativas[chave]
    while fila and agora - fila[0] > JANELA:
        fila.popleft()
    if len(fila) >= MAX_TENTATIVAS:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Muitas tentativas. Espere alguns minutos.")
    fila.append(agora)


def limpar_limites() -> None:
    _tentativas.clear()


def iniciar_sessao(db: Db, resposta: Response, prof: Profissional) -> None:
    cfg = get_settings()
    token = novo_token()
    db.add(SessaoLogin(profissional_id=prof.id, token_hash=hash_token(token), expira_em=agora_utc() + timedelta(days=cfg.sessao_dias)))
    db.commit()
    resposta.set_cookie(
        COOKIE,
        token,
        max_age=cfg.sessao_dias * 86400,
        httponly=True,  # o JavaScript da página não consegue ler o cookie
        secure=cfg.cookie_seguro,
        samesite="lax",
        path="/",
    )


@router.post("/cadastro", response_model=ProfissionalSaida, status_code=201)
def cadastrar(dados: Cadastro, db: Db, resposta: Response, request: Request) -> Profissional:
    _limitar(f"cad:{request.client.host if request.client else '-'}")
    email = dados.email.lower()
    if db.scalar(select(Profissional.id).where(Profissional.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com este e-mail.")
    prof = Profissional(nome=dados.nome, email=email, senha_hash=gerar_hash_senha(dados.senha), profissao=dados.profissao, chave_pix=email)
    db.add(prof)
    db.flush()
    iniciar_sessao(db, resposta, prof)
    return prof


@router.post("/entrar", response_model=ProfissionalSaida)
def entrar(dados: Login, db: Db, resposta: Response, request: Request) -> Profissional:
    _limitar(f"login:{request.client.host if request.client else '-'}")
    prof = db.scalar(select(Profissional).where(Profissional.email == dados.email.lower()))
    # Mesma mensagem para e-mail inexistente e senha errada.
    if not senha_confere(prof.senha_hash if prof else None, dados.senha) or prof is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha incorretos.")
    iniciar_sessao(db, resposta, prof)
    return prof


@router.post("/sair", status_code=204)
def sair(db: Db, resposta: Response, fch_sessao: Annotated[str | None, Cookie()] = None) -> None:
    if fch_sessao:
        db.execute(delete(SessaoLogin).where(SessaoLogin.token_hash == hash_token(fch_sessao)))
        db.commit()
    resposta.delete_cookie(COOKIE, path="/")


@router.get("/eu", response_model=ProfissionalSaida)
def eu(prof: Prof) -> Profissional:
    return prof


@router.put("/eu", response_model=ProfissionalSaida)
def configurar(dados: Configuracoes, prof: Prof, db: Db) -> Profissional:
    for campo, valor in dados.model_dump(exclude_none=True).items():
        setattr(prof, campo, valor)
    db.commit()
    return prof
