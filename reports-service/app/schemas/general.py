from typing import Any, Dict, List, Optional
from pydantic import BaseModel
from app.schemas.common import PeriodoInfo

class DashboardKpiItem(BaseModel):
    amount: float = 0.0
    amount_prev_year: float = 0.0
    trend: Optional[float] = None
    variacion_anual_pct: Optional[float] = None
    # Compatibilidad con KpiMetrica
    valor: Optional[float] = None
    variacion_pct: Optional[float] = None

class RendimientoAlquileresKpi(BaseModel):
    amount: float = 0.0
    amount_prev_year: float = 0.0
    activeCount: int = 0
    trend: Optional[float] = None
    variacion_anual_pct: Optional[float] = None


class GeneralKpis(BaseModel):
    ingresos_totales: DashboardKpiItem
    gastos_totales: Optional[DashboardKpiItem] = None
    utilidad_neta: Optional[DashboardKpiItem] = None
    rendimiento_alquileres: Optional[RendimientoAlquileresKpi] = None
    # Campos adicionales analíticos
    ingresos_ventas: Optional[DashboardKpiItem] = None
    ingresos_alquileres: Optional[DashboardKpiItem] = None
    utilidad_bruta: Optional[DashboardKpiItem] = None
    margen_neto_pct: float = 0.0

class EvolucionComercialItem(BaseModel):
    label: str
    periodo: Optional[str] = None
    ventas: float = 0.0
    alquileres: float = 0.0
    gastos: float = 0.0
    utilidad: float = 0.0
    ingresos_totales: float = 0.0
    ingresos_ventas: float = 0.0
    ingresos_alquileres: float = 0.0
    ingresos_totales_anterior: Optional[float] = None
    total_anio_anterior: Optional[float] = None


class TopProductoResumen(BaseModel):
    id_producto: int
    nombre: str
    categoria: str
    total_ingresos: float = 0.0
    cantidad: int = 0
    monto: Optional[float] = None

class DesempenoVendedorItem(BaseModel):
    id_usuario: int
    nombre: str
    ventas_count: int = 0
    alquileres_count: int = 0
    total_generado: float = 0.0

class GeneralReportResponse(BaseModel):
    moneda: str = "Bs"
    periodo: PeriodoInfo
    periodo_legible: Optional[str] = None
    usuario_exporta: Optional[str] = None
    kpis: GeneralKpis
    evolucion_comercial: List[EvolucionComercialItem] = []
    top_productos: List[TopProductoResumen] = []
    desempeno_vendedores: List[DesempenoVendedorItem] = []
