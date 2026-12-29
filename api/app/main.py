"""Ponto de entrada da API (FastAPI)."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.db import Base, SessionLocal, engine
from app.demo import apagar_demos_antigas
from app.routers import auth, cobrancas, demo, pacientes, painel, portal, sessoes
from app.servicos import executar_rotina

log = logging.getLogger("fechamento")
METODOS_SEGUROS = {"GET", "HEAD", "OPTIONS"}


def rodar_rotina() -> dict[str, int]:
    with SessionLocal() as db:
        resultado = executar_rotina(db)
        resultado["demos_apagadas"] = apagar_demos_antigas(db)
        return resultado


async def _laco_rotina(minutos: int) -> None:
    while True:
        try:
            resultado = await asyncio.to_thread(rodar_rotina)
            log.info("rotina: %s", resultado)
        except Exception:  # a rotina nunca pode derrubar a API
            log.exception("falha na rotina")
        await asyncio.sleep(minutos * 60)


@asynccontextmanager
async def lifespan(_: FastAPI):
    cfg = get_settings()
    cfg.validar_producao()
    Base.metadata.create_all(engine)
    tarefa = asyncio.create_task(_laco_rotina(cfg.rotina_minutos)) if cfg.rotina_minutos > 0 else None
    yield
    if tarefa:
        tarefa.cancel()
        with suppress(asyncio.CancelledError):
            await tarefa


app = FastAPI(
    title="Fechamento API",
    description="Sessões, cobrança por Pix e fechamento do mês para profissionais autônomos da saúde.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def protecoes(request: Request, call_next):
    # CSRF: um site malicioso pode fazer o navegador enviar o cookie de login
    # junto com um POST. Para impedir, ações que mudam dados só são aceitas
    # se vierem do nosso próprio site (cabeçalho Origin). O webhook não usa
    # cookie (é assinado), então fica de fora.
    if request.method not in METODOS_SEGUROS and not request.url.path.startswith("/api/webhooks/") and "fch_sessao" in request.cookies:
        origem = request.headers.get("origin")
        if origem and origem not in get_settings().origens_permitidas:
            return JSONResponse({"detail": "Origem não permitida."}, status_code=403)

    resposta = await call_next(request)
    resposta.headers.setdefault("X-Content-Type-Options", "nosniff")
    resposta.headers.setdefault("Referrer-Policy", "no-referrer")
    resposta.headers.setdefault("X-Frame-Options", "DENY")
    if request.url.path.startswith("/api/") and "Cache-Control" not in resposta.headers:
        resposta.headers["Cache-Control"] = "no-store"
    return resposta


for modulo in (auth, demo, pacientes, sessoes, cobrancas, painel, portal):
    app.include_router(modulo.router)


@app.get("/api/saude", tags=["saude"])
def saude() -> dict[str, str]:
    return {"status": "ok"}
