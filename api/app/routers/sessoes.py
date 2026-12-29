"""Agenda: sessões, presença, faltas e cancelamentos."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.deps import Db, Prof, buscar_do_profissional, sem_fuso
from app.models import Cobranca, Paciente, Sessao
from app.regras import StatusSessao
from app.saidas import sessao_saida
from app.schemas import SessaoAcao, SessaoEntrada, SessaoRemarcar, SessaoSaida
from app.servicos import ConflitoError, aplicar_acao_sessao

router = APIRouter(prefix="/api/sessoes", tags=["sessoes"])


def _saida(db: Db, prof, s: Sessao) -> SessaoSaida:
    return sessao_saida(prof, s, db.get(Cobranca, s.cobranca_id) if s.cobranca_id else None)


def _choque(db: Db, prof, inicio: datetime, duracao: int, ignorar: int | None = None) -> Sessao | None:
    fim = inicio + timedelta(minutes=duracao)
    candidatas = db.scalars(
        select(Sessao).where(
            Sessao.profissional_id == prof.id,
            Sessao.status != StatusSessao.CANCELADA,
            Sessao.inicio < fim,
            Sessao.inicio > inicio - timedelta(hours=4),
        )
    )
    for s in candidatas:
        if s.id != ignorar and s.inicio + timedelta(minutes=s.duracao_min) > inicio:
            return s
    return None


@router.get("", response_model=list[SessaoSaida])
def listar(prof: Prof, db: Db, de: date, ate: date, paciente_id: int | None = None) -> list[SessaoSaida]:
    if (ate - de).days > 120:
        raise HTTPException(422, "Período máximo de 120 dias.")
    consulta = (
        select(Sessao)
        .where(
            Sessao.profissional_id == prof.id,
            Sessao.inicio >= datetime.combine(de, time.min),
            Sessao.inicio < datetime.combine(ate + timedelta(days=1), time.min),
        )
        .order_by(Sessao.inicio)
    )
    if paciente_id is not None:
        consulta = consulta.where(Sessao.paciente_id == paciente_id)
    return [_saida(db, prof, s) for s in db.scalars(consulta)]


@router.post("", response_model=list[SessaoSaida], status_code=201)
def criar(dados: SessaoEntrada, prof: Prof, db: Db) -> list[SessaoSaida]:
    """Agenda uma sessão, ou a mesma sessão por várias semanas seguidas."""
    paciente = buscar_do_profissional(db, Paciente, dados.paciente_id, prof)
    if not paciente.ativo:
        raise HTTPException(status.HTTP_409_CONFLICT, "Paciente inativo.")
    inicio = sem_fuso(dados.inicio)
    criadas: list[Sessao] = []
    for semana in range(dados.repetir_semanas):
        quando = inicio + timedelta(weeks=semana)
        if conflito := _choque(db, prof, quando, dados.duracao_min):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"Choque de horário em {quando:%d/%m %H:%M} com {conflito.paciente.nome}.",
            )
        s = Sessao(
            profissional_id=prof.id, paciente_id=paciente.id, inicio=quando, duracao_min=dados.duracao_min, observacao=dados.observacao
        )
        db.add(s)
        db.flush()
        criadas.append(s)
    db.commit()
    return [_saida(db, prof, s) for s in criadas]


@router.put("/{sessao_id}", response_model=SessaoSaida)
def remarcar(sessao_id: int, dados: SessaoRemarcar, prof: Prof, db: Db) -> SessaoSaida:
    s = buscar_do_profissional(db, Sessao, sessao_id, prof)
    if s.status != StatusSessao.AGENDADA:
        raise HTTPException(status.HTTP_409_CONFLICT, "Só dá para remarcar sessões ainda agendadas.")
    inicio = sem_fuso(dados.inicio)
    duracao = dados.duracao_min or s.duracao_min
    if conflito := _choque(db, prof, inicio, duracao, ignorar=s.id):
        raise HTTPException(status.HTTP_409_CONFLICT, f"Choque de horário com {conflito.paciente.nome}.")
    s.inicio, s.duracao_min = inicio, duracao
    db.commit()
    return _saida(db, prof, s)


@router.post("/{sessao_id}/acao", response_model=SessaoSaida)
def acao(sessao_id: int, dados: SessaoAcao, prof: Prof, db: Db) -> SessaoSaida:
    s = buscar_do_profissional(db, Sessao, sessao_id, prof)
    try:
        aplicar_acao_sessao(db, prof, s, dados.acao)
    except ConflitoError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc
    db.commit()
    return _saida(db, prof, s)


@router.delete("/{sessao_id}", status_code=204)
def apagar(sessao_id: int, prof: Prof, db: Db) -> None:
    """Apaga um horário agendado por engano (sem histórico, sem cobrança)."""
    s = buscar_do_profissional(db, Sessao, sessao_id, prof)
    if s.status != StatusSessao.AGENDADA or s.cobranca_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esta sessão já tem histórico. Use cancelar.")
    db.delete(s)
    db.commit()
