"""Converte registros do banco no formato de resposta da API."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app import regras
from app.models import Cobranca, Paciente, Profissional, Sessao
from app.regras import Modelo, StatusCobranca, StatusSessao
from app.schemas import CobrancaSaida, PacienteSaida, SessaoSaida
from app.servicos import agora_local, hoje_local, saldo_do_pacote


def cobranca_atrasada(c: Cobranca) -> bool:
    return c.status == StatusCobranca.PENDENTE and c.vencimento < hoje_local()


def cobranca_saida(c: Cobranca) -> CobrancaSaida:
    return CobrancaSaida(
        id=c.id,
        paciente_id=c.paciente_id,
        paciente_nome=c.paciente.nome,
        referencia=c.referencia,
        descricao=c.descricao,
        valor_centavos=c.valor_centavos,
        vencimento=c.vencimento,
        status=c.status,
        atrasada=cobranca_atrasada(c),
        pix_copia_e_cola=c.pix_copia_e_cola if c.status == StatusCobranca.PENDENTE else "",
        pago_em=c.pago_em,
        valor_pago_centavos=c.valor_pago_centavos,
        recibo_emitido=c.recibo_emitido_em is not None,
    )


def sessao_saida(prof: Profissional, s: Sessao, cobranca: Cobranca | None = None) -> SessaoSaida:
    return SessaoSaida(
        id=s.id,
        paciente_id=s.paciente_id,
        paciente_nome=s.paciente.nome,
        inicio=s.inicio,
        duracao_min=s.duracao_min,
        status=s.status,
        abonada=s.abonada,
        cobravel=regras.sessao_e_cobravel(StatusSessao(s.status), abonada=s.abonada, cobra_falta=prof.cobra_falta),
        observacao=s.observacao,
        cobranca_id=s.cobranca_id,
        cobranca_status=cobranca.status if cobranca else None,
    )


def paciente_saida(db: Session, prof: Profissional, p: Paciente) -> PacienteSaida:
    pendentes = [c for c in p.cobrancas if c.status == StatusCobranca.PENDENTE]
    atrasadas = [c for c in pendentes if cobranca_atrasada(c)]
    agora = agora_local()
    futuras = sorted(s.inicio for s in p.sessoes if s.status == StatusSessao.AGENDADA and s.inicio >= agora)
    saldo = saldo_do_pacote(db, prof, p)[0] if p.modelo == Modelo.PACOTE else None
    return PacienteSaida(
        id=p.id,
        nome=p.nome,
        email=p.email,
        telefone=p.telefone,
        cpf_mascarado=f"***.***.*{p.cpf_final[:2]}-{p.cpf_final[2:]}" if p.cpf_final else "",
        tem_cpf=bool(p.cpf_cifrado),
        modelo=p.modelo,
        valor_sessao_centavos=p.valor_sessao_centavos,
        valor_mensal_centavos=p.valor_mensal_centavos,
        dia_vencimento=p.dia_vencimento,
        sessoes_por_pacote=p.sessoes_por_pacote,
        ativo=p.ativo,
        em_aberto_centavos=sum(c.valor_centavos for c in pendentes),
        atrasado_centavos=sum(c.valor_centavos for c in atrasadas),
        saldo_pacote=saldo,
        proxima_sessao=futuras[0] if futuras else None,
        situacao="atrasado" if atrasadas else ("pendente" if pendentes else "em_dia"),
    )
