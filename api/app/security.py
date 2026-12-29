"""Senhas, tokens e criptografia de dados pessoais."""

from __future__ import annotations

import base64
import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from cryptography.fernet import Fernet, InvalidToken

from app.config import get_settings

# Argon2id: o algoritmo recomendado hoje para guardar senhas.
_hasher = PasswordHasher()
# Hash de mentira para gastar o mesmo tempo quando o e-mail não existe
# (assim ninguém descobre quais e-mails têm conta pelo tempo de resposta).
_HASH_FALSO = _hasher.hash("senha-que-nao-existe")


def gerar_hash_senha(senha: str) -> str:
    return _hasher.hash(senha)


def senha_confere(hash_salvo: str | None, senha: str) -> bool:
    try:
        return _hasher.verify(hash_salvo or _HASH_FALSO, senha) and hash_salvo is not None
    except (VerificationError, InvalidHashError):
        return False


def novo_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _fernet() -> Fernet:
    chave = get_settings().chave_dados
    if not chave:
        # Em dev, deriva uma chave fixa do segredo padrão. Em produção a
        # configuração obriga a definir FCH_CHAVE_DADOS.
        chave = base64.urlsafe_b64encode(hashlib.sha256(b"fechamento-dev").digest()).decode()
    return Fernet(chave.encode())


def cifrar(texto: str) -> str:
    return _fernet().encrypt(texto.encode()).decode() if texto else ""


def decifrar(texto: str) -> str:
    if not texto:
        return ""
    try:
        return _fernet().decrypt(texto.encode()).decode()
    except InvalidToken:
        return ""
