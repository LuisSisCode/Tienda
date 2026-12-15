from typing import List, Optional
from pydantic import BaseModel
from app.schemas.common import PeriodoInfo, GranularidadEnum, KpiMetrica, DonutItem, CurvaTemporalItem, PaginationMeta

class AnulacionesKpi(BaseModel):
    count: int = 0
    monto: float = 0.0
    percent: float = 0.0

class VentasKpis(BaseModel):
    total_ventas: KpiMetrica
    ticket_promedio: KpiMetrica
    metodo_lider: Optional[str] = None
    metodo_lider_por_monto: Optional[str] = None
    metodo_lider_por_transacciones: Optional[str] = None
    anulaciones: AnulacionesKpi

class VentasDonuts(BaseModel):
    estado_ventas: List[DonutItem] = []
    ventas_por_categoria: List[DonutItem] = []

class VendedorRankingItem(BaseModel):
    rank: int
    id_usuario: int
    nombre: str
    ventas_count: int
    monto: float
    percent: float

class VentaItemDetalle(BaseModel):
    nombre: str
    cantidad: int
    precio_unitario: float
    subtotal: float
    anulado: bool = False

class VentaTablaRow(BaseModel):
    id_venta: int
    numero_boleta: Optional[str] = None
    fecha_hora: Optional[str] = None
    estado: str
    total: float
    subtotal: float
    descuento: float = 0.0
    monto_recibido: Optional[float] = None
    cambio: Optional[float] = None
    vendedor: Optional[str] = None
    metodo_pago: Optional[str] = None
    items: List[VentaItemDetalle] = []

class TablaVentasPaginada(BaseModel):
    data: List[VentaTablaRow] = []
    meta: PaginationMeta

class VentasReportResponse(BaseModel):
    periodo: PeriodoInfo
    granularidad: GranularidadEnum
    kpis: VentasKpis
    donuts: VentasDonuts
    curva_temporal: List[CurvaTemporalItem] = []
    ranking_vendedores: List[VendedorRankingItem] = []
    total_vendedores: int = 0
    tabla: TablaVentasPaginada
