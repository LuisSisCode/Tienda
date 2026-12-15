from typing import Any, Dict, List, Optional
import httpx
import logging
from app.core.config import settings
from app.core.exceptions import LaravelServiceUnavailableException

logger = logging.getLogger("reports_service")

class LaravelClient:
    """
    Cliente asíncrono para consumir endpoints internos de Laravel
    y obtener datos transaccionales crudos para su procesamiento analítico.
    """
    def __init__(self):
        self.base_url = settings.laravel_base_url.rstrip("/")
        self.headers = {
            "Authorization": f"Bearer {settings.laravel_api_key}",
            "Accept": "application/json",
            "X-Client-Service": "reports-microservice-python"
        }
        self.timeout = httpx.Timeout(settings.laravel_timeout_seconds)

    async def _fetch(self, path: str, params: Optional[Dict[str, Any]] = None) -> Any:
        url = f"{self.base_url}{path}"
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.get(url, params=params, headers=self.headers)
                if response.status_code >= 400:
                    logger.warning(f"Error {response.status_code} desde Laravel en {path}: {response.text}")
                    if response.status_code in (404, 422):
                        return response.json()
                    raise LaravelServiceUnavailableException(
                        f"Error en servicio Laravel: HTTP {response.status_code}"
                    )
                return response.json()
        except (httpx.ConnectError, httpx.TimeoutException, httpx.NetworkError) as e:
            logger.error(f"Fallo de conexión al backend Laravel ({url}): {e}")
            raise LaravelServiceUnavailableException(
                "No se pudo establecer conexión con el backend de Laravel"
            )

    async def get_ventas_raw(
        self,
        desde: Optional[str] = None,
        hasta: Optional[str] = None,
        id_usuario: Optional[int] = None,
        id_metodo_pago: Optional[int] = None,
        estado: Optional[str] = None,
        buscar: Optional[str] = None,
    ) -> Dict[str, Any]:
        params = {}
        if desde: params["desde"] = desde
        if hasta: params["hasta"] = hasta
        if id_usuario: params["id_usuario"] = id_usuario
        if id_metodo_pago: params["id_metodo_pago"] = id_metodo_pago
        if estado: params["estado"] = estado
        if buscar: params["buscar"] = buscar
        return await self._fetch("/api/internal/reportes-data/ventas", params)


    async def get_alquileres_raw(
        self,
        desde: Optional[str] = None,
        hasta: Optional[str] = None,
        id_usuario: Optional[int] = None,
        estado: Optional[str] = None,
        buscar: Optional[str] = None,
        periodo: Optional[str] = None,
        fecha_desde: Optional[str] = None,
        fecha_hasta: Optional[str] = None,
    ) -> Dict[str, Any]:
        params = {}
        if desde: params["desde"] = desde
        if hasta: params["hasta"] = hasta
        if id_usuario: params["id_usuario"] = id_usuario
        if estado: params["estado"] = estado
        if buscar: params["buscar"] = buscar
        if periodo: params["periodo"] = periodo
        if fecha_desde: params["fecha_desde"] = fecha_desde
        if fecha_hasta: params["fecha_hasta"] = fecha_hasta
        return await self._fetch("/api/internal/reportes-data/alquileres", params)


    async def get_productos_raw(
        self,
        desde: Optional[str] = None,
        hasta: Optional[str] = None,
        id_categoria: Optional[int] = None,
        id_inventario: Optional[int] = None,
        buscar: Optional[str] = None,
        tipo_manejo: Optional[str] = None,
        estado_stock: Optional[str] = None,
        periodo: Optional[str] = None,
        fecha_desde: Optional[str] = None,
        fecha_hasta: Optional[str] = None,
    ) -> Dict[str, Any]:
        params = {}
        if desde: params["desde"] = desde
        if hasta: params["hasta"] = hasta
        if id_categoria: params["id_categoria"] = id_categoria
        if id_inventario: params["id_inventario"] = id_inventario
        if buscar: params["buscar"] = buscar
        if tipo_manejo: params["tipo_manejo"] = tipo_manejo
        if estado_stock: params["estado_stock"] = estado_stock
        if periodo: params["periodo"] = periodo
        if fecha_desde: params["fecha_desde"] = fecha_desde
        if fecha_hasta: params["fecha_hasta"] = fecha_hasta
        return await self._fetch("/api/internal/reportes-data/productos", params)


    async def get_general_raw(
        self,
        desde: Optional[str] = None,
        hasta: Optional[str] = None,
        periodo: Optional[str] = None,
        fecha_desde: Optional[str] = None,
        fecha_hasta: Optional[str] = None,
    ) -> Dict[str, Any]:
        params = {}
        if desde: params["desde"] = desde
        if hasta: params["hasta"] = hasta
        if periodo: params["periodo"] = periodo
        if fecha_desde: params["fecha_desde"] = fecha_desde
        if fecha_hasta: params["fecha_hasta"] = fecha_hasta
        return await self._fetch("/api/internal/reportes-data/general", params)

    async def get_dashboard_raw(
        self,
        desde: Optional[str] = None,
        hasta: Optional[str] = None,
        periodo: Optional[str] = None,
        fecha_desde: Optional[str] = None,
        fecha_hasta: Optional[str] = None,
    ) -> Dict[str, Any]:
        params = {}
        if desde: params["desde"] = desde
        if hasta: params["hasta"] = hasta
        if periodo: params["periodo"] = periodo
        if fecha_desde: params["fecha_desde"] = fecha_desde
        if fecha_hasta: params["fecha_hasta"] = fecha_hasta
        return await self._fetch("/api/internal/reportes-data/dashboard", params)


    async def get_financiero_raw(
        self,
        desde: Optional[str] = None,
        hasta: Optional[str] = None,
        tipo: Optional[str] = None,
        buscar: Optional[str] = None,
        periodo: Optional[str] = None,
        fecha_desde: Optional[str] = None,
        fecha_hasta: Optional[str] = None,
    ) -> Dict[str, Any]:
        params = {}
        if desde: params["desde"] = desde
        if hasta: params["hasta"] = hasta
        if tipo: params["tipo"] = tipo
        if buscar: params["buscar"] = buscar
        if periodo: params["periodo"] = periodo
        if fecha_desde: params["fecha_desde"] = fecha_desde
        if fecha_hasta: params["fecha_hasta"] = fecha_hasta
        return await self._fetch("/api/internal/reportes-data/financiero", params)



