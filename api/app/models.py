"""Tabelas do banco.

Regra de ouro do multi-tenant: toda tabela com dado de cliente tem
profissional_id, e toda consulta filtra por ele (ver deps.buscar_do_profissional).
"""

from __future__ import annotations

from datetime import UTC, date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


def agora_utc() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class Profissional(Base):
    __tablename__ = "profissionais"

    id: Mapped[int] = mapped_column(primary_key=True)
    nome: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    senha_hash: Mapped[str] = mapped_column(String(255))
    profissao: Mapped[str] = mapped_column(String(60), default="Psicólogo(a)")
    registro: Mapped[str] = mapped_column(String(40), default="")  # CRP, CREFITO...
    chave_pix: Mapped[str] = mapped_column(String(120), default="")
    cidade: Mapped[str] = mapped_column(String(60), default="Sao Paulo")
    # Política de faltas
    antecedencia_cancelamento_horas: Mapped[int] = mapped_column(Integer, default=24)
    cobra_falta: Mapped[bool] = mapped_column(Boolean, default=True)
    # Cobrança e lembretes
    prazo_pagamento_dias: Mapped[int] = mapped_column(Integer, default=3)
    lembrete_dias_antes: Mapped[int] = mapped_column(Integer, default=2)
    mensagem_lembrete: Mapped[str] = mapped_column(Text, default="")
    # Contas de demonstração são apagadas sozinhas depois de 2 dias.
    demo: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)


class SessaoLogin(Base):
    """Login guardado no servidor: o cookie leva um token aleatório e aqui
    fica só o hash dele. Dá para encerrar a sessão a qualquer momento."""

    __tablename__ = "sessoes_login"

    id: Mapped[int] = mapped_column(primary_key=True)
    profissional_id: Mapped[int] = mapped_column(ForeignKey("profissionais.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expira_em: Mapped[datetime] = mapped_column(DateTime)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)


class Paciente(Base):
    __tablename__ = "pacientes"

    id: Mapped[int] = mapped_column(primary_key=True)
    profissional_id: Mapped[int] = mapped_column(ForeignKey("profissionais.id", ondelete="CASCADE"), index=True)
    nome: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254), default="")
    telefone: Mapped[str] = mapped_column(String(20), default="")
    # CPF é dado pessoal: guardado criptografado (LGPD). O final serve para
    # mostrar mascarado sem precisar abrir.
    cpf_cifrado: Mapped[str] = mapped_column(Text, default="")
    cpf_final: Mapped[str] = mapped_column(String(4), default="")
    modelo: Mapped[str] = mapped_column(String(20), default="por_sessao")
    valor_sessao_centavos: Mapped[int] = mapped_column(Integer, default=0)
    valor_mensal_centavos: Mapped[int] = mapped_column(Integer, default=0)
    dia_vencimento: Mapped[int] = mapped_column(Integer, default=10)
    sessoes_por_pacote: Mapped[int] = mapped_column(Integer, default=4)
    ativo: Mapped[bool] = mapped_column(Boolean, default=True)
    # Link do portal: busca pelo hash; a cópia cifrada deixa o profissional
    # ver o link de novo sem guardar o token em texto puro.
    portal_token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    portal_token_cifrado: Mapped[str] = mapped_column(Text)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)

    sessoes: Mapped[list[Sessao]] = relationship(back_populates="paciente", cascade="all, delete-orphan")
    cobrancas: Mapped[list[Cobranca]] = relationship(back_populates="paciente", cascade="all, delete-orphan")


class Sessao(Base):
    __tablename__ = "sessoes"

    id: Mapped[int] = mapped_column(primary_key=True)
    profissional_id: Mapped[int] = mapped_column(ForeignKey("profissionais.id", ondelete="CASCADE"), index=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id", ondelete="CASCADE"), index=True)
    # Horário local do consultório (fuso de Brasília).
    inicio: Mapped[datetime] = mapped_column(DateTime, index=True)
    duracao_min: Mapped[int] = mapped_column(Integer, default=50)
    status: Mapped[str] = mapped_column(String(20), default="agendada")
    abonada: Mapped[bool] = mapped_column(Boolean, default=False)
    cancelada_em: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    observacao: Mapped[str] = mapped_column(String(200), default="")
    cobranca_id: Mapped[int | None] = mapped_column(ForeignKey("cobrancas.id", ondelete="SET NULL"), nullable=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)

    paciente: Mapped[Paciente] = relationship(back_populates="sessoes")


class Cobranca(Base):
    __tablename__ = "cobrancas"
    # "referencia" identifica a origem (sessao:12, mensal:2027-01, pacote:3).
    # A restrição única impede criar a mesma cobrança duas vezes, mesmo se
    # a rotina rodar em dobro.
    __table_args__ = (UniqueConstraint("paciente_id", "referencia", name="uq_cobranca_referencia"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    profissional_id: Mapped[int] = mapped_column(ForeignKey("profissionais.id", ondelete="CASCADE"), index=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id", ondelete="CASCADE"), index=True)
    referencia: Mapped[str] = mapped_column(String(40))
    descricao: Mapped[str] = mapped_column(String(140))
    valor_centavos: Mapped[int] = mapped_column(Integer)
    sessoes_incluidas: Mapped[int] = mapped_column(Integer, default=0)  # pacotes
    vencimento: Mapped[date] = mapped_column(Date, index=True)
    status: Mapped[str] = mapped_column(String(20), default="pendente", index=True)
    txid: Mapped[str] = mapped_column(String(35), unique=True, index=True)
    pix_copia_e_cola: Mapped[str] = mapped_column(Text)
    provedor: Mapped[str] = mapped_column(String(20), default="simulado")
    pago_em: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    valor_pago_centavos: Mapped[int | None] = mapped_column(Integer, nullable=True)
    recibo_emitido_em: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    criado_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)

    paciente: Mapped[Paciente] = relationship(back_populates="cobrancas")


class EventoWebhook(Base):
    """Cada aviso do provedor de pagamento é gravado pelo id dele: se o
    mesmo aviso chegar de novo (acontece!), não contamos duas vezes."""

    __tablename__ = "eventos_webhook"

    id: Mapped[int] = mapped_column(primary_key=True)
    evento_id: Mapped[str] = mapped_column(String(80), unique=True)
    tipo: Mapped[str] = mapped_column(String(40))
    txid: Mapped[str] = mapped_column(String(35), default="")
    resultado: Mapped[str] = mapped_column(String(40), default="")
    recebido_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)


class Mensagem(Base):
    """Caixa de saída dos lembretes. Um lembrete de cada tipo por cobrança."""

    __tablename__ = "mensagens"
    __table_args__ = (UniqueConstraint("cobranca_id", "tipo", name="uq_mensagem_tipo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    profissional_id: Mapped[int] = mapped_column(ForeignKey("profissionais.id", ondelete="CASCADE"), index=True)
    paciente_id: Mapped[int] = mapped_column(ForeignKey("pacientes.id", ondelete="CASCADE"))
    cobranca_id: Mapped[int] = mapped_column(ForeignKey("cobrancas.id", ondelete="CASCADE"))
    tipo: Mapped[str] = mapped_column(String(20))
    canal: Mapped[str] = mapped_column(String(20), default="email")
    para: Mapped[str] = mapped_column(String(254), default="")
    texto: Mapped[str] = mapped_column(Text)
    criada_em: Mapped[datetime] = mapped_column(DateTime, default=agora_utc)
