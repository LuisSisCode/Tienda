import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.config import settings

@pytest.mark.asyncio
async def test_health_endpoint_public():
    """El endpoint /health debe ser público y devolver 200 sin cabeceras especiales."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["service"] == settings.app_name

@pytest.mark.asyncio
async def test_reportes_unauthorized_without_key():
    """Endpoints bajo /reportes/* deben rechazar peticiones sin la cabecera X-Internal-API-Key (401)."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/reportes/ventas")
        # FastAPI devuelve 422 si falta el header requerido o 401 si se provee inválido
        assert response.status_code in (401, 422)

@pytest.mark.asyncio
async def test_reportes_unauthorized_with_wrong_key():
    """Endpoints bajo /reportes/* deben rechazar peticiones con API Key incorrecta (401)."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get(
            "/reportes/ventas",
            headers={"X-Internal-API-Key": "clave_falsa_invalida"}
        )
        assert response.status_code == 401
        data = response.json()
        assert "unauthorized" in str(data)
