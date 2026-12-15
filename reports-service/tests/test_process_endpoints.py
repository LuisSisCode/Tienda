import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.core.config import settings

@pytest.mark.asyncio
async def test_process_general_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = {
            "X-Internal-API-Key": settings.internal_api_key,
            "Accept": "application/json"
        }
        payload = {
            "data": {
                "ventas": [{"id_venta": 1, "total": 100.0, "estado": "completada", "fecha_hora": "2026-08-15 10:00:00"}],
                "alquileres": [{"id_alquiler": 1, "total_alquiler": 50.0, "estado": "activo", "fecha_inicio": "2026-08-15"}],
                "gastos": [],
                "periodo": {"label": "Este Mes", "inicio": "2026-08-01", "fin": "2026-08-31"}
            },
            "filtros": {"periodo": "este_mes"}
        }
        response = await client.post("/reportes/general/process", json=payload, headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert "kpis" in data
        assert data["kpis"]["ingresos_totales"]["amount"] == 150.0

@pytest.mark.asyncio
async def test_process_ventas_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = {
            "X-Internal-API-Key": settings.internal_api_key,
            "Accept": "application/json"
        }
        payload = {
            "data": {
                "ventas": [{"id_venta": 1, "numero_boleta": "B-001", "total": 200.0, "estado": "completada", "fecha_hora": "2026-08-15 10:00:00"}],
                "periodo": {"label": "Este Mes", "inicio": "2026-08-01", "fin": "2026-08-31"}
            },
            "filtros": {"page": 1, "per_page": 15}
        }
        response = await client.post("/reportes/ventas/process", json=payload, headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert data["kpis"]["total_ventas"]["valor"] == 200.0

@pytest.mark.asyncio
async def test_process_alquileres_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = {
            "X-Internal-API-Key": settings.internal_api_key,
            "Accept": "application/json"
        }
        payload = {
            "data": {
                "alquileres": [{"id_alquiler": 1, "codigo_reserva": "ALQ-001", "total_alquiler": 80.0, "estado": "activo", "fecha_inicio": "2026-08-15", "fecha_fin_prevista": "2099-08-20"}],
                "periodo": {"label": "Este Mes", "inicio": "2026-08-01", "fin": "2026-08-31"}
            },
            "filtros": {"page": 1, "per_page": 15}
        }
        response = await client.post("/reportes/alquileres/process", json=payload, headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert data["kpis"]["activos"] == 1

@pytest.mark.asyncio
async def test_process_productos_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = {
            "X-Internal-API-Key": settings.internal_api_key,
            "Accept": "application/json"
        }
        payload = {
            "data": {
                "productos": [{"id_producto": 1, "nombre": "Traje Azul", "categoria": "Trajes", "stock_actual": 10, "stock_minimo": 2, "unidades_vendidas": 3, "ingresos": 300.0, "utilidad": 150.0}],
                "periodo": {"label": "Este Mes", "inicio": "2026-08-01", "fin": "2026-08-31"}
            },
            "filtros": {"page": 1, "per_page": 15}
        }
        response = await client.post("/reportes/productos/process", json=payload, headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert data["kpis"]["total_catalogo"] == 1

@pytest.mark.asyncio
async def test_process_financiero_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = {
            "X-Internal-API-Key": settings.internal_api_key,
            "Accept": "application/json"
        }
        payload = {
            "data": {
                "movimientos": [{"id": 1, "fecha": "2026-08-15", "descripcion": "Venta Tienda", "tipo": "ingreso", "monto": 500.0}],
                "periodo": {"label": "Este Mes", "inicio": "2026-08-01", "fin": "2026-08-31"}
            },
            "filtros": {"page": 1, "per_page": 15}
        }
        response = await client.post("/reportes/financiero/process", json=payload, headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert data["kpis"]["total_ingresos"]["valor"] == 500.0
