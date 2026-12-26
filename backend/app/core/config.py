"""Configurazione applicativa letta dalle variabili d'ambiente."""

from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://officina:officina@db:5432/officina"

    secret_key: str
    access_token_expire_minutes: int = 480
    jwt_algorithm: str = "HS256"

    admin_username: str = "admin"
    admin_password: str = ""
    admin_full_name: str = "Amministratore"

    # Elenco di origini separate da virgola. Vuoto = nessuna origine esterna
    # (il frontend passa dal proxy nginx sulla stessa origine).
    cors_origins: str = ""

    login_max_attempts: int = 5
    login_window_minutes: int = 15
    login_max_attempts_per_ip: int = 20

    # Documentazione interattiva delle API (/api/docs). Disattivata per default:
    # con l'applicazione esposta su Internet non va pubblicata.
    enable_api_docs: bool = False

    # Email (facoltativa): se SMTP_HOST è vuoto l'invio email è disattivato.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    smtp_security: Literal["starttls", "ssl", "none"] = "starttls"

    # WhatsApp Cloud API (facoltativa): senza token e ID numero l'invio automatico è disattivato.
    whatsapp_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_api_version: str = "v24.0"
    whatsapp_template_language: str = "it"
    whatsapp_template_reminder: str = "promemoria_manutenzione"
    whatsapp_template_tires: str = "cambio_gomme"

    # Prefisso internazionale usato per i numeri WhatsApp quando il numero non lo contiene.
    default_phone_prefix: str = "39"

    @field_validator("secret_key")
    @classmethod
    def check_secret_key(cls, v: str) -> str:
        if len(v) < 32 or v.startswith("cambia-questa-chiave"):
            raise ValueError(
                "SECRET_KEY deve essere una stringa casuale di almeno 32 caratteri (vedi README)"
            )
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def email_enabled(self) -> bool:
        return bool(self.smtp_host and (self.smtp_from or self.smtp_username))

    @property
    def whatsapp_configured(self) -> bool:
        return bool(self.whatsapp_token and self.whatsapp_phone_number_id)


@lru_cache
def get_settings() -> Settings:
    return Settings()
