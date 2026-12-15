from typing import List, Optional, Union, Dict, Any
from pydantic import BaseModel
from app.schemas.common import PeriodoInfo, KpiMetrica, DonutItem, PaginationMeta

class CategoriaInfo(BaseModel):
    id_inventario: int
    nombre: str

class KpiSimple(BaseModel):
    valor: float = 0.0
    variacion_pct: Optional[float] = None
    variacion_anual_pct: Optional[float] = None

class SaludCosteo(BaseModel):
    pct_con_costo_cargado: float = 100.0
    unidades_sin_costo: int = 0
    unidades_totales: int = 0

class AlertaStockItem(BaseModel):
    id_producto: int
    nombre: str
    stock_actual: int
    stock_minimo: int
    categoria: str
    estado_alerta: str = "bajo"  # 'agotado' o 'bajo'
    estado_stock: str = "bajo"
    thumbnail_url: Optional[str] = None

class TopProductoItem(BaseModel):
    rank: int
    id_producto: int
    nombre: str
    categoria: str
    unidades: int
    unidades_vendidas: int = 0
    ingresos: float
    utilidad: float = 0.0
    margen_pct: float = 0.0
    tipo: str = "venta"  # 'venta' o 'alquiler'

class TopProductosCategorizado(BaseModel):
    por_ingresos: List[TopProductoItem] = []
    por_utilidad: List[TopProductoItem] = []
    por_unidades: List[TopProductoItem] = []
    por_margen: List[TopProductoItem] = []

class TallaDistribucionItem(BaseModel):
    label: str
    count: int = 0
    color: str = "#6366f1"
    percent: float = 0.0

class ColorDistribucionItem(BaseModel):
    label: str
    count: int = 0
    color_hex: Optional[str] = None
    color: str = "#6366f1"
    percent: float = 0.0

class DistribucionTallaColor(BaseModel):
    tallas: List[TallaDistribucionItem] = []
    colores: List[ColorDistribucionItem] = []

class ProductosDonuts(BaseModel):
    distribucion_categoria: List[DonutItem] = []
    distribucion_talla_color: DistribucionTallaColor = DistribucionTallaColor()

class ProductosKpis(BaseModel):
    total_catalogo: int = 0
    stock_total_unidades: int = 0
    productos_activos: KpiSimple = KpiSimple()
    stock_bajo: KpiSimple = KpiSimple()
    productos_agotados: KpiSimple = KpiSimple()
    stock_agotado: KpiSimple = KpiSimple()
    ingresos_totales: KpiMetrica = KpiMetrica()
    utilidad_total: KpiSimple = KpiSimple()
    utilidad_neta: KpiSimple = KpiSimple()
    margen_ponderado: KpiSimple = KpiSimple()
    margen_promedio: KpiSimple = KpiSimple()
    salud_costeo: SaludCosteo = SaludCosteo()
    costeo_auditoria: SaludCosteo = SaludCosteo()
    unidades_vendidas: KpiMetrica = KpiMetrica()
    utilidad_estimada: float = 0.0
    margen_promedio_pct: float = 0.0

class ProductoTablaRow(BaseModel):
    id_producto: int
    nombre: str
    codigo_barras: Optional[str] = None
    categoria: str
    subcategoria: Optional[str] = None
    marca: Optional[str] = "General"
    id_inventario: Optional[int] = None
    tipo_manejo: str
    stock_actual: int
    stock_minimo: int = 0
    precio_venta: Optional[float] = None
    precio_alquiler: Optional[float] = None
    unidades_vendidas: int = 0
    ingresos: float = 0.0
    ingresos_ventas: Optional[float] = 0.0
    ingresos_alquiler: Optional[float] = 0.0
    utilidad: float = 0.0
    margen_pct: float = 0.0
    estado_stock: str = "normal"
    thumbnail_url: Optional[str] = None
    variantes_piezas: List[Dict[str, Any]] = []


class TablaProductosPaginada(BaseModel):
    data: List[ProductoTablaRow] = []
    meta: PaginationMeta

class ProductosReportResponse(BaseModel):
    moneda: str = "Bs"
    periodo: PeriodoInfo
    periodo_legible: str
    categoria_legible: str
    usuario_exporta: Optional[str] = None
    categorias_lista: List[CategoriaInfo] = []
    id_inventario: Optional[int] = None
    kpis: ProductosKpis
    donuts: Union[ProductosDonuts, List[DonutItem]] = []
    top_productos: Union[TopProductosCategorizado, List[TopProductoItem]] = []
    alertas_stock: List[AlertaStockItem] = []
    tabla: TablaProductosPaginada

