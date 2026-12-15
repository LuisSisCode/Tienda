from typing import Any, Dict, List, Optional
from pydantic import BaseModel
from app.schemas.common import PeriodoInfo, PaginationMeta

class CapitalSnapshot(BaseModel):
    fecha_calculo: Optional[str] = None
    saldo_liquido_caja: float = 0.0
    valor_inventario_costo: Optional[float] = None
    valor_inventario_venta: Optional[float] = None
    capital_total_tienda: Optional[float] = None
    productos_sin_costo: int = 0

class KpiFinancieroMetrica(BaseModel):
    valor: float = 0.0
    variacion_pct: Optional[float] = None
    variacion_puntos: Optional[float] = None

class FinancieroKpis(BaseModel):
    total_ingresos: KpiFinancieroMetrica
    total_gastos: KpiFinancieroMetrica
    balance_neto: KpiFinancieroMetrica
    margen_rentabilidad: KpiFinancieroMetrica
    total_retiros: KpiFinancieroMetrica

class DonutFinancieroItem(BaseModel):
    nombre: str
    name: str
    monto: float
    amount: float
    count: int = 0
    percent: float = 0.0
    color: str = "#6366f1"

class FinancieroDonuts(BaseModel):
    gastos_por_categoria: List[DonutFinancieroItem] = []
    ingresos_por_origen: List[DonutFinancieroItem] = []

class ResumenLateral(BaseModel):
    total_ingresos: float = 0.0
    total_gastos: float = 0.0
    balance_neto: float = 0.0

class EvolucionMensualPnlItem(BaseModel):
    mes: str
    label: str
    ingresos: float = 0.0
    gastos: float = 0.0
    gastos_corrientes: float = 0.0
    gastos_no_corrientes: float = 0.0
    retiros: float = 0.0
    utilidad_operativa: float = 0.0
    utilidad_neta: float = 0.0
    balance: Optional[float] = None
    capital: Optional[float] = None


class MovimientoOrigen(BaseModel):
    tipo: str  # 'venta', 'alquiler', 'directo'
    label: str
    id: Optional[int] = None

class FinancieroTablaRow(BaseModel):
    id_financiero: int
    id: str
    fecha: Optional[str] = None
    fecha_formated: Optional[str] = None
    categoria: str = "General"
    tipo: str = "ingreso"
    clasificacion: Optional[str] = None
    clasificacion_faltante: bool = False
    descripcion: str = "Sin descripción"
    monto: float = 0.0
    signo_monto: float = 0.0
    origen: Optional[MovimientoOrigen] = None

class TablaFinancieroPaginada(BaseModel):
    data: List[FinancieroTablaRow] = []
    meta: PaginationMeta

class FinancieroReportResponse(BaseModel):
    moneda: str = "Bs"
    periodo: PeriodoInfo
    periodo_legible: Optional[str] = None
    usuario_exporta: Optional[str] = None
    kpis: FinancieroKpis
    capital_snapshot: CapitalSnapshot
    donuts: FinancieroDonuts
    resumen_lateral: ResumenLateral
    evolucion_mensual: List[EvolucionMensualPnlItem] = []
    tabla: TablaFinancieroPaginada
