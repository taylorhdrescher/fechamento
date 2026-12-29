"""Configuração lida de variáveis de ambiente (ou do arquivo .env).

Nada de segredo no código: em produção cada valor vem do ambiente.
Os padrões abaixo servem só para rodar no seu computador.
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

CHAVE_DEV = "dev-inseguro-troque-em-producao"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="FCH_", extra="ignore")

    ambiente: str = "dev"
    database_url: str = "sqlite:///./fechamento.db"
    # Chave para criptografar CPF e o link do paciente (Fernet, 32 bytes em base64).
    chave_dados: str = ""
    segredo_webhook: str = CHAVE_DEV
    # Endereço público do site, usado nos links enviados aos pacientes.
    url_site: str = "http://localhost:3000"
    # Origens que podem fazer POST/PUT/DELETE com o cookie (proteção CSRF).
    origens_permitidas: list[str] = ["http://localhost:3000", "http://localhost:3001"]
    cookie_seguro: bool = False
    sessao_dias: int = 14
    provedor_pix: str = "simulado"
    # De quanto em quanto tempo a rotina (cobranças do mês + lembretes) roda
    # sozinha. 0 desliga (testes e quando um cron externo chama a rota).
    rotina_minutos: int = 60
    segredo_rotina: str = ""
    fuso: str = "America/Sao_Paulo"

    def validar_producao(self) -> None:
        if self.ambiente != "prod":
            return
        faltando = [
            nome
            for nome, valor in (
                ("FCH_CHAVE_DADOS", self.chave_dados),
                ("FCH_SEGREDO_WEBHOOK", "" if self.segredo_webhook == CHAVE_DEV else self.segredo_webhook),
            )
            if not valor
        ]
        if faltando:
            raise RuntimeError(f"Configure em produção: {', '.join(faltando)}")
        if not self.cookie_seguro:
            raise RuntimeError("Em produção o cookie precisa ser seguro (FCH_COOKIE_SEGURO=true).")


@lru_cache
def get_settings() -> Settings:
    return Settings()
