"""Formato dos dados que entram e saem da API (validados pelo Pydantic).

Tudo que vem do navegador passa por aqui antes de tocar no banco: tamanho
máximo, tipos, valores permitidos. Dinheiro sempre em centavos.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app import regras

Texto = lambda n: Field(default="", max_length=n)  # noqa: E731


class Entrada(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


# --- Conta -----------------------------------------------------------------


class Cadastro(Entrada):
    nome: str = Field(min_length=2, max_length=120)
    email: EmailStr
    senha: str = Field(min_length=8, max_length=128)
    profissao: str = Field(default="Psicólogo(a)", max_length=60)


class Login(Entrada):
    email: EmailStr
    senha: str = Field(min_length=1, max_length=128)


class Configuracoes(Entrada):
    nome: str | None = Field(default=None, min_length=2, max_length=120)
    profissao: str | None = Field(default=None, max_length=60)
    registro: str | None = Field(default=None, max_length=40)
    chave_pix: str | None = Field(default=None, max_length=77)
    cidade: str | None = Field(default=None, max_length=60)
    antecedencia_cancelamento_horas: int | None = Field(default=None, ge=0, le=168)
    cobra_falta: bool | None = None
    prazo_pagamento_dias: int | None = Field(default=None, ge=0, le=30)
    lembrete_dias_antes: int | None = Field(default=None, ge=0, le=10)
    mensagem_lembrete: str | None = Field(default=None, max_length=600)


class ProfissionalSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nome: str
    email: str
    profissao: str
    registro: str
    chave_pix: str
    cidade: str
    antecedencia_cancelamento_horas: int
    cobra_falta: bool
    prazo_pagamento_dias: int
    lembrete_dias_antes: int
    mensagem_lembrete: str
    demo: bool = False


# --- Pacientes -------------------------------------------------------------


class PacienteEntrada(Entrada):
    nome: str = Field(min_length=2, max_length=120)
    email: EmailStr | Literal[""] = ""
    telefone: str = Texto(20)
    cpf: str = Texto(14)
    modelo: regras.Modelo = regras.Modelo.POR_SESSAO
    valor_sessao_centavos: int = Field(default=0, ge=0, le=10_000_00)
    valor_mensal_centavos: int = Field(default=0, ge=0, le=50_000_00)
    dia_vencimento: int = Field(default=10, ge=1, le=31)
    sessoes_por_pacote: int = Field(default=4, ge=1, le=50)

    @field_validator("cpf")
    @classmethod
    def _cpf(cls, valor: str) -> str:
        if valor and not regras.cpf_valido(valor):
            raise ValueError("CPF inválido.")
        return regras.so_digitos(valor)

    @field_validator("telefone")
    @classmethod
    def _tel(cls, valor: str) -> str:
        digitos = regras.so_digitos(valor)
        if digitos and not 10 <= len(digitos) <= 13:
            raise ValueError("Telefone inválido.")
        return digitos


class PacienteAtualizacao(PacienteEntrada):
    ativo: bool = True


class PacienteSaida(BaseModel):
    id: int
    nome: str
    email: str
    telefone: str
    cpf_mascarado: str
    tem_cpf: bool
    modelo: str
    valor_sessao_centavos: int
    valor_mensal_centavos: int
    dia_vencimento: int
    sessoes_por_pacote: int
    ativo: bool
    em_aberto_centavos: int = 0
    atrasado_centavos: int = 0
    saldo_pacote: int | None = None
    proxima_sessao: datetime | None = None
    situacao: Literal["em_dia", "pendente", "atrasado"] = "em_dia"


# --- Sessões ---------------------------------------------------------------


class SessaoEntrada(Entrada):
    paciente_id: int
    inicio: datetime
    duracao_min: int = Field(default=50, ge=10, le=240)
    repetir_semanas: int = Field(default=1, ge=1, le=26)
    observacao: str = Texto(200)


class SessaoRemarcar(Entrada):
    inicio: datetime
    duracao_min: int | None = Field(default=None, ge=10, le=240)


class SessaoAcao(Entrada):
    acao: Literal["realizada", "falta", "cancelar", "reabrir", "abonar", "desabonar"]


class SessaoSaida(BaseModel):
    id: int
    paciente_id: int
    paciente_nome: str
    inicio: datetime
    duracao_min: int
    status: str
    abonada: bool
    cobravel: bool
    observacao: str
    cobranca_id: int | None
    cobranca_status: str | None


# --- Cobranças -------------------------------------------------------------


class CobrancaManual(Entrada):
    paciente_id: int
    descricao: str = Field(min_length=2, max_length=140)
    valor_centavos: int = Field(gt=0, le=50_000_00)
    vencimento: date


class CobrancaSaida(BaseModel):
    id: int
    paciente_id: int
    paciente_nome: str
    referencia: str
    descricao: str
    valor_centavos: int
    vencimento: date
    status: str
    atrasada: bool
    pix_copia_e_cola: str
    pago_em: datetime | None
    valor_pago_centavos: int | None
    recibo_emitido: bool


# --- Fechamento ------------------------------------------------------------


class MarcarRecibos(Entrada):
    cobranca_ids: list[int] = Field(min_length=1, max_length=500)
    emitido: bool = True


class ItemFechamento(BaseModel):
    cobranca_id: int
    paciente_id: int
    paciente: str
    cpf: str
    cpf_valido: bool
    descricao: str
    valor_centavos: int
    pago_em: date
    recibo_emitido: bool


class Fechamento(BaseModel):
    mes: str
    total_recebido: int
    quantidade: int
    recibos_pendentes: int
    valor_sem_recibo: int
    prazo_carne_leao: date
    dias_para_prazo: int
    sem_cpf: int
    itens: list[ItemFechamento]


# --- Portal do paciente ----------------------------------------------------


class PortalSessao(BaseModel):
    id: int
    inicio: datetime
    duracao_min: int
    status: str
    pode_cancelar: bool
    cancelar_vira_falta: bool


class PortalCobranca(BaseModel):
    id: int
    descricao: str
    valor_centavos: int
    vencimento: date
    status: str
    atrasada: bool
    pix_copia_e_cola: str
    pago_em: datetime | None


class Portal(BaseModel):
    paciente: str
    profissional: str
    profissao: str
    registro: str
    antecedencia_cancelamento_horas: int
    cobra_falta: bool
    sessoes: list[PortalSessao]
    em_aberto: list[PortalCobranca]
    pagas: list[PortalCobranca]
    total_em_aberto: int
