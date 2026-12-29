"""Pacientes do profissional logado."""

from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import select

from app import regras
from app.deps import Db, Prof, buscar_do_profissional
from app.models import Paciente
from app.saidas import paciente_saida
from app.schemas import PacienteAtualizacao, PacienteEntrada, PacienteSaida
from app.security import cifrar, decifrar, hash_token, novo_token
from app.servicos import link_portal, verificar_pacote

router = APIRouter(prefix="/api/pacientes", tags=["pacientes"])


def _aplicar(p: Paciente, dados: PacienteEntrada) -> None:
    valores = dados.model_dump()
    cpf = valores.pop("cpf")
    for campo, valor in valores.items():
        setattr(p, campo, valor)
    p.cpf_cifrado = cifrar(cpf) if cpf else ""
    p.cpf_final = cpf[-4:] if cpf else ""


def _novo_link(p: Paciente) -> None:
    token = novo_token()
    p.portal_token_hash = hash_token(token)
    p.portal_token_cifrado = cifrar(token)


@router.get("", response_model=list[PacienteSaida])
def listar(prof: Prof, db: Db, incluir_inativos: bool = False) -> list[PacienteSaida]:
    consulta = select(Paciente).where(Paciente.profissional_id == prof.id).order_by(Paciente.nome)
    if not incluir_inativos:
        consulta = consulta.where(Paciente.ativo.is_(True))
    return [paciente_saida(db, prof, p) for p in db.scalars(consulta)]


@router.post("", response_model=PacienteSaida, status_code=201)
def criar(dados: PacienteEntrada, prof: Prof, db: Db) -> PacienteSaida:
    p = Paciente(profissional_id=prof.id)
    _aplicar(p, dados)
    _novo_link(p)
    db.add(p)
    db.flush()
    verificar_pacote(db, prof, p)  # pacote: já gera a cobrança do primeiro
    db.commit()
    return paciente_saida(db, prof, p)


@router.get("/{paciente_id}", response_model=PacienteSaida)
def detalhar(paciente_id: int, prof: Prof, db: Db) -> PacienteSaida:
    return paciente_saida(db, prof, buscar_do_profissional(db, Paciente, paciente_id, prof))


@router.put("/{paciente_id}", response_model=PacienteSaida)
def atualizar(paciente_id: int, dados: PacienteAtualizacao, prof: Prof, db: Db) -> PacienteSaida:
    p = buscar_do_profissional(db, Paciente, paciente_id, prof)
    cpf_antigo = decifrar(p.cpf_cifrado)
    # CPF vazio na edição = manter o atual (o navegador nunca recebe o CPF).
    if not dados.cpf and cpf_antigo:
        dados = dados.model_copy(update={"cpf": cpf_antigo})
    _aplicar(p, dados)
    db.flush()
    verificar_pacote(db, prof, p)
    db.commit()
    return paciente_saida(db, prof, p)


@router.delete("/{paciente_id}", status_code=204)
def apagar(paciente_id: int, prof: Prof, db: Db) -> None:
    """Apaga o paciente e todo o histórico dele (direito de exclusão da LGPD)."""
    db.delete(buscar_do_profissional(db, Paciente, paciente_id, prof))
    db.commit()


@router.get("/{paciente_id}/cpf")
def ver_cpf(paciente_id: int, prof: Prof, db: Db) -> dict[str, str]:
    p = buscar_do_profissional(db, Paciente, paciente_id, prof)
    return {"cpf": regras.formatar_cpf(decifrar(p.cpf_cifrado))}


@router.get("/{paciente_id}/link")
def ver_link(paciente_id: int, prof: Prof, db: Db) -> dict[str, str]:
    return {"link": link_portal(buscar_do_profissional(db, Paciente, paciente_id, prof))}


@router.post("/{paciente_id}/link")
def trocar_link(paciente_id: int, prof: Prof, db: Db) -> dict[str, str]:
    """Gera um link novo; o antigo para de funcionar na hora."""
    p = buscar_do_profissional(db, Paciente, paciente_id, prof)
    _novo_link(p)
    db.commit()
    return {"link": link_portal(p)}
