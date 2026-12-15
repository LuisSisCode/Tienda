import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "American Giana - Reports Microservice"
    app_env: str = "development"
    debug: bool = False
    port: int = 8001
    host: str = "0.0.0.0"

    # API key que Laravel debe enviar en la cabecera X-Internal-API-Key
    internal_api_key: str = "american_giana_internal_secret_key_2026"

    # Conexión saliente a endpoints de Laravel
    laravel_base_url: str = "http://localhost:8000"
    laravel_api_key: str = "laravel_internal_secret_key_2026"
    laravel_timeout_seconds: int = 15

    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()
