"""Botão "Experimentar a demo": cria uma conta de mentira e já entra nela."""

from fastapi import APIRouter, Request, Response

from app.demo import criar_demo
from app.deps import Db
from app.models import Profissional
from app.routers.auth import _limitar, iniciar_sessao
from app.schemas import ProfissionalSaida

router = APIRouter(prefix="/api/demo", tags=["demo"])


@router.post("", response_model=ProfissionalSaida, status_code=201)
def demo(db: Db, resposta: Response, request: Request) -> Profissional:
    _limitar(f"demo:{request.client.host if request.client else '-'}")
    prof = criar_demo(db)
    iniciar_sessao(db, resposta, prof)
    return prof
