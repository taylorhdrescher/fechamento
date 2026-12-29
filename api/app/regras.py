"""Regras de negócio puras: não acessam banco nem rede.

Tudo que decide "quanto cobrar", "quando lembrar" e "o que entra no
fechamento" mora aqui, para ser testado isoladamente e mudado com
segurança quando as regras (ou a Receita) mudarem.

Dinheiro é sempre em centavos (int): 0.1 + 0.2 != 0.3 em ponto flutuante.
"""

from __future__ import annotations

import calendar
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import StrEnum


class Modelo(StrEnum):
    POR_SESSAO = "por_sessao"
    PACOTE = "pacote"
    MENSAL = "mensal"


class StatusSessao(StrEnum):
    AGENDADA = "agendada"
    REALIZADA = "realizada"
    FALTA = "falta"
    CANCELADA = "cancelada"


class StatusCobranca(StrEnum):
    PENDENTE = "pendente"
    PAGA = "paga"
    CANCELADA = "cancelada"


class TipoLembrete(StrEnum):
    ANTES = "antes"
    NO_DIA = "no_dia"
    ATRASO = "atraso"


# ---------------------------------------------------------------------------
# Faltas e cancelamentos
# ---------------------------------------------------------------------------


def status_do_cancelamento(inicio: datetime, cancelado_em: datetime, antecedencia_horas: int) -> StatusSessao:
    """Paciente cancelou: com antecedência é cancelamento; em cima da hora,
    vale como falta (regra combinada no contrato terapêutico)."""
    if inicio - cancelado_em >= timedelta(hours=max(0, antecedencia_horas)):
        return StatusSessao.CANCELADA
    return StatusSessao.FALTA


def sessao_e_cobravel(status: StatusSessao, *, abonada: bool, cobra_falta: bool) -> bool:
    """Sessão feita sempre conta. Falta conta se o profissional cobra falta
    e não abonou aquela em especial. Agendada e cancelada não contam."""
    if status == StatusSessao.REALIZADA:
        return True
    if status == StatusSessao.FALTA:
        return cobra_falta and not abonada
    return False


# ---------------------------------------------------------------------------
# Datas
# ---------------------------------------------------------------------------


def data_no_mes(ano: int, mes: int, dia: int) -> date:
    """Dia 31 em fevereiro vira o último dia do mês."""
    return date(ano, mes, min(max(1, dia), calendar.monthrange(ano, mes)[1]))


def proximo_mes(ano: int, mes: int) -> tuple[int, int]:
    return (ano + 1, 1) if mes == 12 else (ano, mes + 1)


def ultimo_dia_util(ano: int, mes: int) -> date:
    """Último dia útil (segunda a sexta) do mês. Não considera feriados."""
    dia = date(ano, mes, calendar.monthrange(ano, mes)[1])
    while dia.weekday() >= 5:
        dia -= timedelta(days=1)
    return dia


def prazo_carne_leao(ano: int, mes: int) -> date:
    """O Carnê-Leão de um mês vence no último dia útil do mês seguinte."""
    return ultimo_dia_util(*proximo_mes(ano, mes))


def referencia_mes(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def ler_mes(texto: str) -> tuple[int, int]:
    """'2027-01' -> (2027, 1). Erro claro para formato inválido."""
    try:
        ano_txt, mes_txt = texto.split("-")
        ano, mes = int(ano_txt), int(mes_txt)
    except ValueError as exc:
        raise ValueError("Mês deve estar no formato AAAA-MM.") from exc
    if not (2000 <= ano <= 2100 and 1 <= mes <= 12):
        raise ValueError("Mês fora do intervalo aceito.")
    return ano, mes


# ---------------------------------------------------------------------------
# Mensalidade
# ---------------------------------------------------------------------------


def vencimento_mensal(hoje: date, dia_vencimento: int) -> date:
    return data_no_mes(hoje.year, hoje.month, dia_vencimento)


def deve_gerar_mensal(hoje: date, dia_vencimento: int, antecedencia_dias: int = 5) -> bool:
    """A mensalidade do mês é criada alguns dias antes do vencimento, para dar
    tempo do lembrete sair. Depois do vencimento ela também é criada (quem
    entrou no meio do mês ou o sistema ficou parado)."""
    venc = vencimento_mensal(hoje, dia_vencimento)
    return hoje >= venc - timedelta(days=antecedencia_dias)


# ---------------------------------------------------------------------------
# Pacotes
# ---------------------------------------------------------------------------


def saldo_pacote(sessoes_compradas: int, sessoes_usadas: int) -> int:
    return max(0, sessoes_compradas) - max(0, sessoes_usadas)


def precisa_novo_pacote(saldo: int, tem_pacote_em_aberto: bool, limite: int = 1) -> bool:
    """Quando sobra 1 sessão (ou menos), já cobra o próximo pacote, para o
    paciente pagar antes de acabar. Só cria se não houver um em aberto."""
    return saldo <= limite and not tem_pacote_em_aberto


# ---------------------------------------------------------------------------
# Régua de lembretes
# ---------------------------------------------------------------------------

DIAS_ATRASO_LEMBRETE = 3


def lembrete_devido(hoje: date, vencimento: date, dias_antes: int) -> TipoLembrete | None:
    """Qual lembrete (se algum) cabe hoje para uma cobrança pendente.

    Janelas, para não perder o envio se a rotina falhar um dia:
    - ANTES: de (vencimento - dias_antes) até a véspera;
    - NO_DIA: no dia do vencimento;
    - ATRASO: a partir de 3 dias depois.
    Quem garante "uma vez só" é o banco (um registro por cobrança e tipo).
    """
    if hoje == vencimento:
        return TipoLembrete.NO_DIA
    if hoje > vencimento:
        return TipoLembrete.ATRASO if (hoje - vencimento).days >= DIAS_ATRASO_LEMBRETE else None
    if dias_antes > 0 and hoje >= vencimento - timedelta(days=dias_antes):
        return TipoLembrete.ANTES
    return None


MENSAGEM_PADRAO = (
    "Olá, {nome}! Passando para lembrar do pagamento de {valor} "
    "({descricao}), com vencimento em {vencimento}. "
    "Você pode pagar por Pix neste link: {link}. Obrigado(a)!"
)


def formatar_reais(centavos: int) -> str:
    """12345 -> 'R$ 123,45' (sem depender do locale do servidor)."""
    sinal = "-" if centavos < 0 else ""
    reais, cents = divmod(abs(int(centavos)), 100)
    milhar = f"{reais:,}".replace(",", ".")
    return f"{sinal}R$ {milhar},{cents:02d}"


def montar_mensagem(modelo: str, **campos: str) -> str:
    """Preenche o texto do lembrete. Campos desconhecidos no modelo ficam como
    estão, em vez de quebrar o envio."""

    class _Seguro(dict):
        def __missing__(self, chave: str) -> str:
            return "{" + chave + "}"

    return (modelo or MENSAGEM_PADRAO).format_map(_Seguro(campos))


# ---------------------------------------------------------------------------
# Fechamento do mês
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Pagamento:
    cobranca_id: int
    paciente: str
    valor_centavos: int
    pago_em: date
    recibo_emitido: bool


@dataclass(frozen=True)
class ResumoFechamento:
    total_recebido: int
    quantidade: int
    recibos_pendentes: int
    valor_sem_recibo: int
    prazo_carne_leao: date


def resumir_fechamento(pagamentos: list[Pagamento], ano: int, mes: int) -> ResumoFechamento:
    do_mes = [p for p in pagamentos if p.pago_em.year == ano and p.pago_em.month == mes]
    pendentes = [p for p in do_mes if not p.recibo_emitido]
    return ResumoFechamento(
        total_recebido=sum(p.valor_centavos for p in do_mes),
        quantidade=len(do_mes),
        recibos_pendentes=len(pendentes),
        valor_sem_recibo=sum(p.valor_centavos for p in pendentes),
        prazo_carne_leao=prazo_carne_leao(ano, mes),
    )


# ---------------------------------------------------------------------------
# CPF
# ---------------------------------------------------------------------------


def so_digitos(texto: str) -> str:
    return "".join(c for c in str(texto or "") if c.isdigit())


def cpf_valido(cpf: str) -> bool:
    """Valida os dois dígitos verificadores do CPF."""
    d = so_digitos(cpf)
    if len(d) != 11 or d == d[0] * 11:
        return False
    for tamanho in (9, 10):
        soma = sum(int(d[i]) * (tamanho + 1 - i) for i in range(tamanho))
        digito = (soma * 10) % 11 % 10
        if digito != int(d[tamanho]):
            return False
    return True


def formatar_cpf(cpf: str) -> str:
    d = so_digitos(cpf)
    return f"{d[:3]}.{d[3:6]}.{d[6:9]}-{d[9:]}" if len(d) == 11 else d


def mascarar_cpf(cpf: str) -> str:
    """Mostra só o final: ***.***.*89-01."""
    d = so_digitos(cpf)
    return f"***.***.*{d[7:9]}-{d[9:]}" if len(d) == 11 else ""
