from typing import List, Optional
from pydantic import BaseModel
from app.schemas.common import PeriodoInfo, GranularidadEnum, KpiMetrica, DonutItem, CurvaTemporalItem, PaginationMeta

class GarantiaDetalle(BaseModel):
    tipo: str = "efectivo"
    monto: float = 0.0
    devuelto: bool = False

class AlquileresKpis(BaseModel):
    activos: int = 0
    atrasados: int = 0
    devueltos: int = 0
    ingresos_alquiler: KpiMetrica
    ingresos_multas: float = 0.0
    ticket_promedio: KpiMetrica
    garantias_retenidas_monto: float = 0.0
    garantias_retenidas_count: int = 0

class AlquileresDonuts(BaseModel):
    estado_alquileres: List[DonutItem] = []
    alquileres_por_categoria: List[DonutItem] = []
    tipo_garantia: List[DonutItem] = []

class BloqueAtrasadosItem(BaseModel):
    id_alquiler: int
    codigo_reserva: Optional[str] = None
    cliente: Optional[str] = None
    telefono: Optional[str] = None
    producto: Optional[str] = None
    fecha_fin_prevista: Optional[str] = None
    dias_retraso: int = 0
    mora_acumulada: float = 0.0

class ProximaDevolucionItem(BaseModel):
    id_alquiler: int
    codigo_reserva: Optional[str] = None
    cliente: Optional[str] = None
    telefono: Optional[str] = None
    fecha_devolucion_prevista: Optional[str] = None
    prendas: List[str] = []


class AlquilerItemDetalle(BaseModel):
    nombre: str
    codigo_prenda: Optional[str] = None
    categoria: Optional[str] = "General"
    precio_unitario: float = 0.0
    subtotal: float = 0.0
    condicion_entrega: Optional[str] = "Normal"
    condicion_devolucion: Optional[str] = "-"

class AlquilerTablaRow(BaseModel):
    id_alquiler: int
    codigo_reserva: Optional[str] = None
    cliente: Optional[str] = None
    telefono: Optional[str] = None
    fecha_inicio: Optional[str] = None
    fecha_fin_prevista: Optional[str] = None
    fecha_devolucion_real: Optional[str] = None
    estado: str
    total_alquiler: float
    deposito_garantia: float = 0.0
    multa_retraso: float = 0.0
    multa_danio: float = 0.0
    vendedor: Optional[str] = None
    garantia: Optional[GarantiaDetalle] = None
    items: List[AlquilerItemDetalle] = []


class TablaAlquileresPaginada(BaseModel):
    data: List[AlquilerTablaRow] = []
    meta: PaginationMeta

class AlquileresReportResponse(BaseModel):
    periodo: PeriodoInfo
    granularidad: GranularidadEnum
    kpis: AlquileresKpis
    donuts: AlquileresDonuts
    curva_temporal: List[CurvaTemporalItem] = []
    bloque_atrasados: List[BloqueAtrasadosItem] = []
    proximas_devoluciones: List[ProximaDevolucionItem] = []
    total_proximas_7_dias: int = 0
    tabla: TablaAlquileresPaginada
