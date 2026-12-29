import os
import tempfile
from pathlib import Path

# Precisa vir ANTES de importar o app: a conexão é criada na importação.
_pasta = Path(tempfile.mkdtemp(prefix="fechamento-testes-"))
os.environ.setdefault("FCH_DATABASE_URL", f"sqlite:///{_pasta / 'teste.db'}")
os.environ["FCH_ROTINA_MINUTOS"] = "0"
os.environ["FCH_SEGREDO_WEBHOOK"] = "segredo-de-teste"
os.environ["FCH_SEGREDO_ROTINA"] = "rotina-de-teste"

import pytest
from fastapi.testclient import TestClient

from app.db import Base, SessionLocal, engine
from app.main import app
from app.routers.auth import limpar_limites

ORIGEM = {"origin": "http://localhost:3000"}


@pytest.fixture(autouse=True)
def banco_limpo():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    limpar_limites()
    yield


@pytest.fixture
def db():
    with SessionLocal() as sessao:
        yield sessao


def novo_cliente() -> TestClient:
    return TestClient(app, headers=ORIGEM)


def cadastrar(cliente: TestClient, email: str = "ana@exemplo.com", nome: str = "Ana Lima") -> dict:
    r = cliente.post("/api/auth/cadastro", json={"nome": nome, "email": email, "senha": "senha-forte-123"})
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture
def cliente() -> TestClient:
    with novo_cliente() as c:
        cadastrar(c)
        yield c
