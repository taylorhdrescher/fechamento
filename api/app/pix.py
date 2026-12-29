"""Pix: o "copia e cola" (BR Code), o QR Code e o provedor de pagamento.

O BR Code segue o padrão EMV QRCPS-MPM do Banco Central: uma sequência de
campos "ID + tamanho + valor", terminando com um CRC16 que o app do banco
confere antes de aceitar o código.

O provedor de pagamento é uma interface. Em desenvolvimento usamos o
SIMULADO, que confirma pagamentos pelo mesmo caminho de um provedor real
(webhook assinado). Para produção entraria um adaptador de um intermediador
(Asaas, Efí...) implementando a mesma interface.
"""

from __future__ import annotations

import hashlib
import hmac
import io
import json
import secrets
import time
import unicodedata
from dataclasses import dataclass
from typing import Protocol

import segno

# ---------------------------------------------------------------------------
# BR Code
# ---------------------------------------------------------------------------


def _campo(id_: str, valor: str) -> str:
    if len(valor) > 99:
        raise ValueError(f"Campo {id_} passa de 99 caracteres.")
    return f"{id_}{len(valor):02d}{valor}"


def crc16_ccitt(texto: str) -> str:
    """CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF), em hexadecimal."""
    crc = 0xFFFF
    for byte in texto.encode("utf-8"):
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) if crc & 0x8000 else (crc << 1)
            crc &= 0xFFFF
    return f"{crc:04X}"


def _limpar(texto: str, tamanho: int) -> str:
    """O BR Code aceita só ASCII simples: tira acentos e corta no limite."""
    sem_acento = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    limpo = "".join(c for c in sem_acento if c.isalnum() or c in " .-").strip()
    return (limpo or "NA")[:tamanho].upper()


def gerar_txid() -> str:
    """Identificador da cobrança: até 25 letras/números (regra do Pix)."""
    return secrets.token_hex(12)[:25].upper()


def br_code(*, chave: str, nome: str, cidade: str, valor_centavos: int, txid: str) -> str:
    if valor_centavos <= 0:
        raise ValueError("Valor do Pix deve ser maior que zero.")
    conta = _campo("00", "br.gov.bcb.pix") + _campo("01", chave.strip())
    payload = (
        _campo("00", "01")  # versão do formato
        + _campo("26", conta)  # dados da conta Pix
        + _campo("52", "0000")  # categoria do comerciante
        + _campo("53", "986")  # moeda: real
        + _campo("54", f"{valor_centavos / 100:.2f}")
        + _campo("58", "BR")
        + _campo("59", _limpar(nome, 25))
        + _campo("60", _limpar(cidade, 15))
        + _campo("62", _campo("05", txid))
        + "6304"
    )
    return payload + crc16_ccitt(payload)


def qr_svg(conteudo: str) -> str:
    """SVG completo (com xmlns), para funcionar como <img src=...>."""
    saida = io.BytesIO()
    segno.make(conteudo, error="m").save(saida, kind="svg", xmldecl=False, scale=6, border=2, dark="#0b1220", light="#ffffff")
    return saida.getvalue().decode()


# ---------------------------------------------------------------------------
# Webhook assinado
# ---------------------------------------------------------------------------

TOLERANCIA_SEGUNDOS = 300


def assinar(segredo: str, timestamp: int, corpo: bytes) -> str:
    mensagem = str(timestamp).encode() + b"." + corpo
    return "sha256=" + hmac.new(segredo.encode(), mensagem, hashlib.sha256).hexdigest()


def assinatura_valida(segredo: str, timestamp: str | None, assinatura: str | None, corpo: bytes, agora: int | None = None) -> bool:
    """Confere que o aviso veio de quem tem o segredo e é recente (evita
    que alguém reenvie um aviso antigo capturado: "replay")."""
    if not segredo or not timestamp or not assinatura:
        return False
    try:
        ts = int(timestamp)
    except ValueError:
        return False
    agora = int(time.time()) if agora is None else agora
    if abs(agora - ts) > TOLERANCIA_SEGUNDOS:
        return False
    return hmac.compare_digest(assinar(segredo, ts, corpo), assinatura)


# ---------------------------------------------------------------------------
# Provedor
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class CobrancaPix:
    txid: str
    copia_e_cola: str


class ProvedorPix(Protocol):
    nome: str

    def criar_cobranca(self, *, chave: str, nome: str, cidade: str, valor_centavos: int) -> CobrancaPix: ...


class ProvedorSimulado:
    """Gera BR Codes válidos (dá para ler no app do banco), mas o dinheiro
    não vai para lugar nenhum: o pagamento é confirmado pelo simulador."""

    nome = "simulado"

    def criar_cobranca(self, *, chave: str, nome: str, cidade: str, valor_centavos: int) -> CobrancaPix:
        txid = gerar_txid()
        return CobrancaPix(txid=txid, copia_e_cola=br_code(chave=chave, nome=nome, cidade=cidade, valor_centavos=valor_centavos, txid=txid))


def evento_pagamento(txid: str, valor_centavos: int) -> bytes:
    """Corpo do aviso de pagamento, no formato que o webhook espera."""
    return json.dumps(
        {"id": f"evt_{secrets.token_hex(8)}", "tipo": "pix.pago", "txid": txid, "valor_centavos": valor_centavos},
        separators=(",", ":"),
    ).encode()
