from enum import Enum
from typing import Any, List, Optional
from pydantic import BaseModel, Field, ConfigDict

class PeriodoEnum(str, Enum):
    HOY = "hoy"
    ESTA_SEMANA = "esta_semana"
    ESTE_MES = "este_mes"
    ESTE_ANIO = "este_anio"
    TODO = "todo"
    PERSONALIZADO = "personalizado"

class GranularidadEnum(str, Enum):
    HORA = "hora"
    DIA = "dia"
    SEMANA = "semana"
    MES = "mes"

class FormatoExportEnum(str, Enum):
    JSON = "json"
    EXCEL = "excel"
    XLSX = "xlsx"
    PDF = "pdf"

class PeriodoInfo(BaseModel):
    label: str
    inicio: Optional[str] = None
    fin: Optional[str] = None

class KpiMetrica(BaseModel):
    valor: float = 0.0
    valor_prev_year: Optional[float] = 0.0
    count: Optional[int] = 0
    variacion_pct: Optional[float] = None
    variacion_anual_pct: Optional[float] = None

class DonutItem(BaseModel):
    nombre: str
    estado: Optional[str] = None
    categoria: Optional[str] = None
    count: Optional[int] = None
    monto: float = 0.0
    percent: float = 0.0

class CurvaTemporalItem(BaseModel):
    label: str
    ventas: Optional[int] = None
    alquileres: Optional[int] = None
    monto: float = 0.0
    multas: Optional[float] = 0.0
    atrasados: Optional[int] = 0
    ventas_anterior: Optional[int] = None
    monto_anterior: Optional[float] = None

class PaginationMeta(BaseModel):
    current_page: int = 1
    per_page: int = 15
    total: int = 0
    last_page: int = 1
    from_item: Optional[int] = Field(None, alias="from")
    to_item: Optional[int] = Field(None, alias="to")

    model_config = ConfigDict(populate_by_name=True)

