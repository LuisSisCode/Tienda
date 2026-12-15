import secrets
from fastapi import Header, HTTPException, status
from app.core.config import settings

async def verify_internal_key(
    x_internal_api_key: str = Header(..., description="Clave de autenticación inter-servicio")
) -> str:
    """
    Verifica que la petición provenga de un servicio autorizado (Laravel)
    comparando de forma segura la API key recibida.
    """
    if not x_internal_api_key or not secrets.compare_digest(x_internal_api_key, settings.internal_api_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": "unauthorized", "message": "Acceso no autorizado al microservicio de reportes"}
        )
    return x_internal_api_key
