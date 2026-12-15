from typing import Any, Dict, Optional
from fastapi import APIRouter, Body, Depends, Query, Response, HTTPException, status
from app.core.security import verify_internal_key
from app.core.exceptions import InvalidDateRangeException
from app.schemas.common import GranularidadEnum, FormatoExportEnum
from app.schemas.ventas import VentasReportResponse
from app.schemas.alquileres import AlquileresReportResponse
from app.schemas.productos import ProductosReportResponse
from app.schemas.general import GeneralReportResponse
from app.schemas.financiero import FinancieroReportResponse
from app.reports.ventas import obtener_reporte_ventas, procesar_reporte_ventas
from app.reports.alquileres import obtener_reporte_alquileres, procesar_reporte_alquileres
from app.reports.productos import obtener_reporte_productos, procesar_reporte_productos
from app.reports.general import obtener_reporte_general, obtener_reporte_dashboard, procesar_reporte_general
from app.reports.financiero import obtener_reporte_financiero, procesar_reporte_financiero
from app.export.excel import generar_excel_reporte
from app.export.pdf import generar_pdf_reporte

router = APIRouter(
    prefix="/reportes",
    tags=["Reportes y Analítica"],
    dependencies=[Depends(verify_internal_key)]
)

def _validar_fechas(desde: Optional[str], hasta: Optional[str]):
    if desde and hasta and desde > hasta:
        raise InvalidDateRangeException("La fecha de inicio no puede ser posterior a la fecha de fin")

# ─────────────────────────────────────────────────────────────────────────────
# 1. DASHBOARD Y RESUMEN GENERAL EJECUTIVO
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/general", response_model=GeneralReportResponse, summary="Resumen General Ejecutivo")
@router.get("/dashboard", response_model=GeneralReportResponse, summary="Dashboard Ejecutivo Principal")
@router.get("/resumen", response_model=GeneralReportResponse, summary="Resumen General v2")
async def get_reporte_general(
    fecha_inicio: Optional[str] = Query(None, description="Fecha de inicio (YYYY-MM-DD)"),
    fecha_fin: Optional[str] = Query(None, description="Fecha de fin (YYYY-MM-DD)"),
    periodo: Optional[str] = Query(None, description="Periodo rápido (este_mes, hoy, esta_semana, etc.)"),
    fecha_desde: Optional[str] = Query(None),
    fecha_hasta: Optional[str] = Query(None),
    desde: Optional[str] = Query(None),
    hasta: Optional[str] = Query(None)
):
    f_ini = fecha_inicio or fecha_desde or desde
    f_fin = fecha_fin or fecha_hasta or hasta
    _validar_fechas(f_ini, f_fin)
    return await obtener_reporte_general(
        fecha_inicio=f_ini,
        fecha_fin=f_fin,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        desde=desde,
        hasta=hasta
    )

@router.post("/general/process", response_model=GeneralReportResponse, summary="Procesar Resumen General desde datos Laravel")
@router.post("/dashboard/process", response_model=GeneralReportResponse, summary="Procesar Dashboard desde datos Laravel")
@router.post("/resumen/process", response_model=GeneralReportResponse, summary="Procesar Resumen desde datos Laravel")
async def process_reporte_general(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    return procesar_reporte_general(
        datos_ventas=data.get("ventas", []),
        datos_alquileres=data.get("alquileres", []),
        datos_gastos=data.get("gastos"),
        datos_anteriores_ventas=data.get("datos_anteriores_ventas"),
        datos_anteriores_alquileres=data.get("datos_anteriores_alquileres"),
        datos_anteriores_gastos=data.get("datos_anteriores_gastos"),
        datos_yoy_ventas=data.get("datos_yoy_ventas"),
        datos_yoy_alquileres=data.get("datos_yoy_alquileres"),
        datos_yoy_gastos=data.get("datos_yoy_gastos"),
        periodo_info=data.get("periodo")
    )

@router.get("/general/exportar", summary="Exportar Resumen General / Dashboard")
@router.get("/dashboard/exportar", summary="Exportar Dashboard Ejecutivo")
async def exportar_reporte_general(
    formato: FormatoExportEnum = Query(FormatoExportEnum.EXCEL, description="Formato (excel/pdf)"),
    fecha_inicio: Optional[str] = Query(None),
    fecha_fin: Optional[str] = Query(None),
    periodo: Optional[str] = Query(None),
    fecha_desde: Optional[str] = Query(None),
    fecha_hasta: Optional[str] = Query(None),
    desde: Optional[str] = Query(None),
    hasta: Optional[str] = Query(None)
):
    f_ini = fecha_inicio or fecha_desde or desde
    f_fin = fecha_fin or fecha_hasta or hasta
    _validar_fechas(f_ini, f_fin)
    rep = await obtener_reporte_general(
        fecha_inicio=f_ini,
        fecha_fin=f_fin,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        desde=desde,
        hasta=hasta
    )

    headers = ["Período / Mes", "Ventas (Bs)", "Alquileres (Bs)", "Gastos (Bs)", "Utilidad Neta (Bs)"]
    filas = [
        [
            r.label,
            r.ventas,
            r.alquileres,
            r.gastos,
            r.utilidad
        ]
        for r in rep.evolucion_comercial
    ]

    kpis_dict = {
        "Ingresos Totales": f"Bs {rep.kpis.ingresos_totales.amount:,.2f}",
        "Gastos Totales": f"Bs {(rep.kpis.gastos_totales.amount if rep.kpis.gastos_totales else 0):,.2f}",
        "Utilidad Neta": f"Bs {(rep.kpis.utilidad_neta.amount if rep.kpis.utilidad_neta else 0):,.2f}",
        "Margen Neto": f"{rep.kpis.margen_neto_pct}%"
    }

    if formato in (FormatoExportEnum.EXCEL, FormatoExportEnum.XLSX):
        content = generar_excel_reporte("Resumen General Ejecutivo", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_general.xlsx"}
        )
    elif formato == FormatoExportEnum.PDF:
        content = generar_pdf_reporte("Resumen General Ejecutivo", headers, filas, kpis_dict, rep.periodo.label)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_general.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")

@router.post("/general/exportar-process", summary="Exportar Resumen General procesado")
@router.post("/dashboard/exportar-process", summary="Exportar Dashboard procesado")
async def exportar_process_reporte_general(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    formato = str(filtros.get("formato", "excel")).lower()

    rep = procesar_reporte_general(
        datos_ventas=data.get("ventas", []),
        datos_alquileres=data.get("alquileres", []),
        datos_gastos=data.get("gastos"),
        datos_anteriores_ventas=data.get("datos_anteriores_ventas"),
        datos_anteriores_alquileres=data.get("datos_anteriores_alquileres"),
        datos_anteriores_gastos=data.get("datos_anteriores_gastos"),
        datos_yoy_ventas=data.get("datos_yoy_ventas"),
        datos_yoy_alquileres=data.get("datos_yoy_alquileres"),
        datos_yoy_gastos=data.get("datos_yoy_gastos"),
        periodo_info=data.get("periodo")
    )

    headers = ["Período / Mes", "Ventas (Bs)", "Alquileres (Bs)", "Gastos (Bs)", "Utilidad Neta (Bs)"]
    filas = [
        [
            r.label,
            r.ventas,
            r.alquileres,
            r.gastos,
            r.utilidad
        ]
        for r in rep.evolucion_comercial
    ]

    kpis_dict = {
        "Ingresos Totales": f"Bs {rep.kpis.ingresos_totales.amount:,.2f}",
        "Gastos Totales": f"Bs {(rep.kpis.gastos_totales.amount if rep.kpis.gastos_totales else 0):,.2f}",
        "Utilidad Neta": f"Bs {(rep.kpis.utilidad_neta.amount if rep.kpis.utilidad_neta else 0):,.2f}",
        "Margen Neto": f"{rep.kpis.margen_neto_pct}%"
    }

    if formato in ("excel", "xlsx"):
        content = generar_excel_reporte("Resumen General Ejecutivo", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_general.xlsx"}
        )
    elif formato == "pdf":
        content = generar_pdf_reporte("Resumen General Ejecutivo", headers, filas, kpis_dict, rep.periodo.label)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_general.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")

# ─────────────────────────────────────────────────────────────────────────────
# 2. REPORTE FINANCIERO Y P&L (LIBRO DE CAJA)
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/financiero", response_model=FinancieroReportResponse, summary="Reporte Financiero y P&L")
async def get_reporte_financiero(
    fecha_inicio: Optional[str] = Query(None, description="Fecha inicio (YYYY-MM-DD)"),
    fecha_fin: Optional[str] = Query(None, description="Fecha fin (YYYY-MM-DD)"),
    fecha_desde: Optional[str] = Query(None, description="Alias fecha inicio (YYYY-MM-DD)"),
    fecha_hasta: Optional[str] = Query(None, description="Alias fecha fin (YYYY-MM-DD)"),
    periodo: Optional[str] = Query(None, description="Período rápido (hoy, esta_semana, este_mes, este_anio, etc.)"),
    tipo: Optional[str] = Query(None, description="Filtrar por tipo (ingreso/egreso)"),
    buscar: Optional[str] = Query(None, description="Búsqueda por texto o ID"),
    page: int = Query(1, ge=1, description="Número de página"),
    per_page: int = Query(15, ge=1, le=500, description="Registros por página"),
    sort_by: str = Query("fecha", description="Campo de ordenamiento"),
    sort_dir: str = Query("desc", description="Dirección de orden (asc/desc)")
):
    f_ini = fecha_inicio or fecha_desde
    f_fin = fecha_fin or fecha_hasta
    _validar_fechas(f_ini, f_fin)
    return await obtener_reporte_financiero(
        fecha_inicio=f_ini,
        fecha_fin=f_fin,
        tipo=tipo,
        buscar=buscar,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        page=page,
        per_page=per_page,
        sort_by=sort_by,
        sort_dir=sort_dir
    )

@router.post("/financiero/process", response_model=FinancieroReportResponse, summary="Procesar Reporte Financiero desde datos Laravel")
async def process_reporte_financiero(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    return procesar_reporte_financiero(
        datos_libro_caja=data.get("movimientos", []),
        snapshot_raw=data.get("capital_snapshot"),
        datos_anteriores=data.get("datos_anteriores"),
        datos_evolucion_mensual=data.get("evolucion_mensual"),
        periodo_info=data.get("periodo"),
        tipo=filtros.get("tipo"),
        buscar=filtros.get("buscar"),
        page=int(filtros.get("page", 1)),
        per_page=int(filtros.get("per_page", 15)),
        sort_by=filtros.get("sort_by", "fecha"),
        sort_dir=filtros.get("sort_dir", "desc")
    )

@router.get("/financiero/exportar", summary="Exportar Reporte Financiero")
async def exportar_reporte_financiero(
    formato: FormatoExportEnum = Query(FormatoExportEnum.EXCEL, description="Formato (excel/pdf)"),
    fecha_inicio: Optional[str] = Query(None),
    fecha_fin: Optional[str] = Query(None),
    fecha_desde: Optional[str] = Query(None),
    fecha_hasta: Optional[str] = Query(None),
    periodo: Optional[str] = Query(None),
    tipo: Optional[str] = Query(None),
    buscar: Optional[str] = Query(None)
):
    f_ini = fecha_inicio or fecha_desde
    f_fin = fecha_fin or fecha_hasta
    _validar_fechas(f_ini, f_fin)
    rep = await obtener_reporte_financiero(
        fecha_inicio=f_ini,
        fecha_fin=f_fin,
        tipo=tipo,
        buscar=buscar,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        page=1,
        per_page=5000
    )

    headers = ["ID", "Fecha", "Descripción", "Categoría", "Tipo", "Monto (Bs)", "Origen"]
    filas = [
        [
            r.id,
            r.fecha or "-",
            r.descripcion,
            r.categoria,
            r.tipo.upper(),
            r.monto,
            r.origen.label if r.origen else "-"
        ]
        for r in rep.tabla.data
    ]

    kpis_dict = {
        "Total Ingresos": f"Bs {rep.kpis.total_ingresos.valor:,.2f}",
        "Total Gastos": f"Bs {rep.kpis.total_gastos.valor:,.2f}",
        "Balance Neto": f"Bs {rep.kpis.balance_neto.valor:,.2f}",
        "Saldo Líquido Caja": f"Bs {rep.capital_snapshot.saldo_liquido_caja:,.2f}",
        "Capital Total Tienda": f"Bs {rep.capital_snapshot.capital_total_tienda:,.2f}" if rep.capital_snapshot.capital_total_tienda is not None else "-",
        "Rentabilidad Operativa": f"{rep.kpis.margen_rentabilidad.valor:.2f}%"
    }

    if formato in (FormatoExportEnum.EXCEL, FormatoExportEnum.XLSX):
        content = generar_excel_reporte("Reporte Financiero y Contable", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_financiero.xlsx"}
        )
    elif formato == FormatoExportEnum.PDF:
        content = generar_pdf_reporte("Reporte Financiero y Contable", headers, filas, kpis_dict, rep.periodo.label)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_financiero.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")

@router.post("/financiero/exportar-process", summary="Exportar Reporte Financiero procesado")
async def exportar_process_reporte_financiero(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    formato = str(filtros.get("formato", "excel")).lower()

    rep = procesar_reporte_financiero(
        datos_libro_caja=data.get("movimientos", []),
        snapshot_raw=data.get("capital_snapshot"),
        datos_anteriores=data.get("datos_anteriores"),
        datos_evolucion_mensual=data.get("evolucion_mensual"),
        periodo_info=data.get("periodo"),
        tipo=filtros.get("tipo"),
        buscar=filtros.get("buscar"),
        page=1,
        per_page=5000
    )

    headers = ["ID", "Fecha", "Descripción", "Categoría", "Tipo", "Monto (Bs)", "Origen"]
    filas = [
        [
            r.id,
            r.fecha or "-",
            r.descripcion,
            r.categoria,
            r.tipo.upper(),
            r.monto,
            r.origen.label if r.origen else "-"
        ]
        for r in rep.tabla.data
    ]

    kpis_dict = {
        "Total Ingresos": f"Bs {rep.kpis.total_ingresos.valor:,.2f}",
        "Total Gastos": f"Bs {rep.kpis.total_gastos.valor:,.2f}",
        "Balance Neto": f"Bs {rep.kpis.balance_neto.valor:,.2f}",
        "Saldo Líquido Caja": f"Bs {rep.capital_snapshot.saldo_liquido_caja:,.2f}",
        "Capital Total Tienda": f"Bs {rep.capital_snapshot.capital_total_tienda:,.2f}" if rep.capital_snapshot.capital_total_tienda is not None else "-",
        "Rentabilidad Operativa": f"{rep.kpis.margen_rentabilidad.valor:.2f}%"
    }

    if formato in ("excel", "xlsx"):
        content = generar_excel_reporte("Reporte Financiero y Contable", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_financiero.xlsx"}
        )
    elif formato == "pdf":
        content = generar_pdf_reporte("Reporte Financiero y Contable", headers, filas, kpis_dict, rep.periodo.label)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_financiero.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")

# ─────────────────────────────────────────────────────────────────────────────
# 3. REPORTE DE VENTAS
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/ventas", response_model=VentasReportResponse, summary="Reporte de Ventas")
async def get_reporte_ventas(
    fecha_inicio: Optional[str] = Query(None, description="Fecha inicio (YYYY-MM-DD)"),
    fecha_fin: Optional[str] = Query(None, description="Fecha fin (YYYY-MM-DD)"),
    id_usuario: Optional[int] = Query(None, description="ID del vendedor/usuario"),
    id_metodo_pago: Optional[int] = Query(None, description="ID del método de pago"),
    estado: Optional[str] = Query(None, description="Filtrar por estado"),
    buscar: Optional[str] = Query(None, description="Buscar por número de boleta o ID"),
    granularidad: GranularidadEnum = Query(GranularidadEnum.DIA, description="Granularidad temporal"),
    page: int = Query(1, ge=1, description="Número de página"),
    per_page: int = Query(15, ge=1, le=500, description="Registros por página"),
    sort_by: str = Query("fecha_hora", description="Campo de ordenamiento"),
    sort_dir: str = Query("desc", description="Dirección de orden (asc/desc)")
):
    _validar_fechas(fecha_inicio, fecha_fin)
    return await obtener_reporte_ventas(
        fecha_inicio=fecha_inicio,
        fecha_fin=fecha_fin,
        id_usuario=id_usuario,
        id_metodo_pago=id_metodo_pago,
        estado=estado,
        buscar=buscar,
        granularidad=granularidad.value,
        page=page,
        per_page=per_page,
        sort_by=sort_by,
        sort_dir=sort_dir
    )

@router.post("/ventas/process", response_model=VentasReportResponse, summary="Procesar Reporte de Ventas desde datos Laravel")
async def process_reporte_ventas(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    datos_act = data.get("datos_actuales") if data.get("datos_actuales") is not None else data.get("ventas", [])
    return procesar_reporte_ventas(
        datos_actuales=datos_act,
        datos_anteriores=data.get("datos_anteriores"),
        datos_yoy=data.get("datos_yoy"),
        periodo_info=data.get("periodo"),
        granularidad=filtros.get("granularidad", "dia"),
        page=int(filtros.get("page", 1)),
        per_page=int(filtros.get("per_page", 15)),
        sort_by=filtros.get("sort_by", "fecha_hora"),
        sort_dir=filtros.get("sort_dir", "desc")
    )


@router.get("/ventas/exportar", summary="Exportar Reporte de Ventas")
async def exportar_reporte_ventas(
    formato: FormatoExportEnum = Query(FormatoExportEnum.EXCEL, description="Formato (excel/pdf)"),
    fecha_inicio: Optional[str] = Query(None),
    fecha_fin: Optional[str] = Query(None),
    id_usuario: Optional[int] = Query(None),
    id_metodo_pago: Optional[int] = Query(None),
    estado: Optional[str] = Query(None),
    buscar: Optional[str] = Query(None)
):
    _validar_fechas(fecha_inicio, fecha_fin)
    reporte = await obtener_reporte_ventas(
        fecha_inicio=fecha_inicio,
        fecha_fin=fecha_fin,
        id_usuario=id_usuario,
        id_metodo_pago=id_metodo_pago,
        estado=estado,
        buscar=buscar,
        page=1,
        per_page=5000
    )

    headers = ["ID", "N° Boleta", "Fecha / Hora", "Estado", "Total (Bs)", "Vendedor", "Método de Pago"]
    filas = [
        [
            r.id_venta,
            r.numero_boleta or "-",
            r.fecha_hora or "-",
            r.estado,
            r.total,
            r.vendedor or "-",
            r.metodo_pago or "-"
        ]
        for r in reporte.tabla.data
    ]

    kpis_dict = {
        "Ventas Totales": f"Bs {reporte.kpis.total_ventas.valor:,.2f}",
        "N° Transacciones": reporte.kpis.total_ventas.count,
        "Ticket Promedio": f"Bs {reporte.kpis.ticket_promedio.valor:,.2f}",
        "Anulaciones": f"{reporte.kpis.anulaciones.count} ({reporte.kpis.anulaciones.percent}%)"
    }

    if formato in (FormatoExportEnum.EXCEL, FormatoExportEnum.XLSX):
        content = generar_excel_reporte("Reporte de Ventas", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_ventas.xlsx"}
        )
    elif formato == FormatoExportEnum.PDF:
        content = generar_pdf_reporte("Reporte de Ventas", headers, filas, kpis_dict, reporte.periodo.label)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_ventas.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato de exportación no soportado")

@router.post("/ventas/exportar-process", summary="Exportar Reporte de Ventas procesado")
async def exportar_process_reporte_ventas(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    formato = str(filtros.get("formato", "excel")).lower()
    datos_act = data.get("datos_actuales") if data.get("datos_actuales") is not None else data.get("ventas", [])

    reporte = procesar_reporte_ventas(
        datos_actuales=datos_act,
        datos_anteriores=data.get("datos_anteriores"),
        datos_yoy=data.get("datos_yoy"),
        periodo_info=data.get("periodo"),
        granularidad=filtros.get("granularidad", "dia"),
        page=1,
        per_page=5000
    )

    headers = ["ID", "N° Boleta", "Fecha / Hora", "Estado", "Total (Bs)", "Vendedor", "Método de Pago"]
    filas = [
        [
            r.id_venta,
            r.numero_boleta or "-",
            r.fecha_hora or "-",
            r.estado,
            r.total,
            r.vendedor or "-",
            r.metodo_pago or "-"
        ]
        for r in reporte.tabla.data
    ]

    kpis_dict = {
        "Ventas Totales": f"Bs {reporte.kpis.total_ventas.valor:,.2f}",
        "N° Transacciones": reporte.kpis.total_ventas.count,
        "Ticket Promedio": f"Bs {reporte.kpis.ticket_promedio.valor:,.2f}",
        "Anulaciones": f"{reporte.kpis.anulaciones.count} ({reporte.kpis.anulaciones.percent}%)"
    }

    if formato in ("excel", "xlsx"):
        content = generar_excel_reporte("Reporte de Ventas", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_ventas.xlsx"}
        )
    elif formato == "pdf":
        content = generar_pdf_reporte("Reporte de Ventas", headers, filas, kpis_dict, reporte.periodo.label)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_ventas.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")

# ─────────────────────────────────────────────────────────────────────────────
# 4. REPORTE DE ALQUILERES
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/alquileres", response_model=AlquileresReportResponse, summary="Reporte de Alquileres")
async def get_reporte_alquileres(
    fecha_inicio: Optional[str] = Query(None, description="Fecha inicio (YYYY-MM-DD)"),
    fecha_fin: Optional[str] = Query(None, description="Fecha fin (YYYY-MM-DD)"),
    id_usuario: Optional[int] = Query(None, description="ID del vendedor/usuario"),
    estado: Optional[str] = Query(None, description="Filtrar por estado"),
    buscar: Optional[str] = Query(None, description="Buscar por cliente, teléfono o ID"),
    periodo: Optional[str] = Query(None, description="Periodo rápido"),
    fecha_desde: Optional[str] = Query(None),
    fecha_hasta: Optional[str] = Query(None),
    desde: Optional[str] = Query(None),
    hasta: Optional[str] = Query(None),
    granularidad: GranularidadEnum = Query(GranularidadEnum.DIA, description="Granularidad temporal"),
    page: int = Query(1, ge=1, description="Número de página"),
    per_page: int = Query(15, ge=1, le=500, description="Registros por página"),
    sort_by: str = Query("fecha_inicio", description="Campo de ordenamiento"),
    sort_dir: str = Query("desc", description="Dirección de orden (asc/desc)")
):
    f_ini = fecha_inicio or fecha_desde or desde
    f_fin = fecha_fin or fecha_hasta or hasta
    _validar_fechas(f_ini, f_fin)
    return await obtener_reporte_alquileres(
        fecha_inicio=f_ini,
        fecha_fin=f_fin,
        id_usuario=id_usuario,
        estado=estado,
        buscar=buscar,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        desde=desde,
        hasta=hasta,
        granularidad=granularidad.value,
        page=page,
        per_page=per_page,
        sort_by=sort_by,
        sort_dir=sort_dir
    )

@router.post("/alquileres/process", response_model=AlquileresReportResponse, summary="Procesar Reporte de Alquileres desde datos Laravel")
async def process_reporte_alquileres(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    datos_act = data.get("datos_actuales") if data.get("datos_actuales") is not None else data.get("alquileres", [])
    return procesar_reporte_alquileres(
        datos_actuales=datos_act,
        datos_anteriores=data.get("datos_anteriores"),
        datos_yoy=data.get("datos_yoy"),
        periodo_info=data.get("periodo"),
        granularidad=filtros.get("granularidad", "dia"),
        page=int(filtros.get("page", 1)),
        per_page=int(filtros.get("per_page", 15)),
        sort_by=filtros.get("sort_by", "fecha_inicio"),
        sort_dir=filtros.get("sort_dir", "desc")
    )

@router.get("/alquileres/exportar", summary="Exportar Reporte de Alquileres")
async def exportar_reporte_alquileres(
    formato: FormatoExportEnum = Query(FormatoExportEnum.EXCEL),
    fecha_inicio: Optional[str] = Query(None),
    fecha_fin: Optional[str] = Query(None),
    id_usuario: Optional[int] = Query(None),
    estado: Optional[str] = Query(None),
    buscar: Optional[str] = Query(None),
    periodo: Optional[str] = Query(None),
    fecha_desde: Optional[str] = Query(None),
    fecha_hasta: Optional[str] = Query(None),
    desde: Optional[str] = Query(None),
    hasta: Optional[str] = Query(None)
):
    f_ini = fecha_inicio or fecha_desde or desde
    f_fin = fecha_fin or fecha_hasta or hasta
    _validar_fechas(f_ini, f_fin)
    reporte = await obtener_reporte_alquileres(
        fecha_inicio=f_ini,
        fecha_fin=f_fin,
        id_usuario=id_usuario,
        estado=estado,
        buscar=buscar,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        desde=desde,
        hasta=hasta,
        page=1,
        per_page=5000
    )

    headers = ["ID", "Código", "Cliente", "Fecha Inicio", "Fecha Prevista", "Estado", "Total (Bs)", "Multas/Mora (Bs)", "Garantía (Bs)"]
    filas = [
        [
            r.id_alquiler,
            r.codigo_reserva or "-",
            r.cliente or "-",
            r.fecha_inicio or "-",
            r.fecha_fin_prevista or "-",
            r.estado,
            r.total_alquiler,
            round(r.multa_retraso + r.multa_danio, 2),
            r.deposito_garantia
        ]
        for r in reporte.tabla.data
    ]

    kpis_dict = {
        "Alquileres Activos": reporte.kpis.activos,
        "Atrasados": reporte.kpis.atrasados,
        "Devueltos": reporte.kpis.devueltos,
        "Ingresos Alquiler": f"Bs {reporte.kpis.ingresos_alquiler.valor:,.2f}",
        "Ingresos por Multas": f"Bs {reporte.kpis.ingresos_multas:,.2f}",
        "Ticket Promedio": f"Bs {reporte.kpis.ticket_promedio.valor:,.2f}",
        "Garantías Retenidas": f"Bs {reporte.kpis.garantias_retenidas_monto:,.2f}"
    }

    if formato in (FormatoExportEnum.EXCEL, FormatoExportEnum.XLSX):
        content = generar_excel_reporte("Reporte de Alquileres", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_alquileres.xlsx"}
        )
    elif formato == FormatoExportEnum.PDF:
        content = generar_pdf_reporte("Reporte de Alquileres", headers, filas, kpis_dict, reporte.periodo.label)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_alquileres.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")

@router.post("/alquileres/exportar-process", summary="Exportar Reporte de Alquileres procesado")
async def exportar_process_reporte_alquileres(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    formato = str(filtros.get("formato", "excel")).lower()
    datos_act = data.get("datos_actuales") if data.get("datos_actuales") is not None else data.get("alquileres", [])

    reporte = procesar_reporte_alquileres(
        datos_actuales=datos_act,
        datos_anteriores=data.get("datos_anteriores"),
        datos_yoy=data.get("datos_yoy"),
        periodo_info=data.get("periodo"),
        granularidad=filtros.get("granularidad", "dia"),
        page=1,
        per_page=5000
    )


    headers = ["ID", "Código", "Cliente", "Fecha Inicio", "Fecha Prevista", "Estado", "Total (Bs)", "Multas/Mora (Bs)", "Garantía (Bs)"]
    filas = [
        [
            r.id_alquiler,
            r.codigo_reserva or "-",
            r.cliente or "-",
            r.fecha_inicio or "-",
            r.fecha_fin_prevista or "-",
            r.estado,
            r.total_alquiler,
            round(r.multa_retraso + r.multa_danio, 2),
            r.deposito_garantia
        ]
        for r in reporte.tabla.data
    ]

    kpis_dict = {
        "Alquileres Activos": reporte.kpis.activos,
        "Atrasados": reporte.kpis.atrasados,
        "Devueltos": reporte.kpis.devueltos,
        "Ingresos Alquiler": f"Bs {reporte.kpis.ingresos_alquiler.valor:,.2f}",
        "Ingresos por Multas": f"Bs {reporte.kpis.ingresos_multas:,.2f}",
        "Ticket Promedio": f"Bs {reporte.kpis.ticket_promedio.valor:,.2f}",
        "Garantías Retenidas": f"Bs {reporte.kpis.garantias_retenidas_monto:,.2f}"
    }

    if formato in ("excel", "xlsx"):
        content = generar_excel_reporte("Reporte de Alquileres", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_alquileres.xlsx"}
        )
    elif formato == "pdf":
        content = generar_pdf_reporte("Reporte de Alquileres", headers, filas, kpis_dict, reporte.periodo.label)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_alquileres.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")

# ─────────────────────────────────────────────────────────────────────────────
# 5. REPORTE DE PRODUCTOS / INVENTARIO
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/productos", response_model=ProductosReportResponse, summary="Reporte de Productos")
async def get_reporte_productos(
    fecha_inicio: Optional[str] = Query(None, description="Fecha inicio (YYYY-MM-DD)"),
    fecha_fin: Optional[str] = Query(None, description="Fecha fin (YYYY-MM-DD)"),
    id_categoria: Optional[int] = Query(None, description="ID de categoría de inventario"),
    id_inventario: Optional[int] = Query(None, description="ID de categoría de inventario"),
    buscar: Optional[str] = Query(None, description="Búsqueda por nombre o ID"),
    tipo_manejo: Optional[str] = Query(None, description="Tipo de manejo (stock / pieza_unica)"),
    estado_stock: Optional[str] = Query(None, description="Estado de stock (normal / bajo / agotado)"),
    periodo: Optional[str] = Query(None, description="Período predefinido"),
    fecha_desde: Optional[str] = Query(None, description="Alias de fecha inicio"),
    fecha_hasta: Optional[str] = Query(None, description="Alias de fecha fin"),
    desde: Optional[str] = Query(None, description="Alias de fecha inicio"),
    hasta: Optional[str] = Query(None, description="Alias de fecha fin"),
    page: int = Query(1, ge=1, description="Número de página"),
    per_page: int = Query(15, ge=1, le=500, description="Registros por página"),
    sort_by: str = Query("ingresos", description="Campo de ordenamiento"),
    sort_dir: str = Query("desc", description="Dirección de orden (asc/desc)")
):
    f_ini = fecha_inicio or fecha_desde or desde
    f_fin = fecha_fin or fecha_hasta or hasta
    _validar_fechas(f_ini, f_fin)
    cat_id = id_categoria or id_inventario
    return await obtener_reporte_productos(
        fecha_inicio=f_ini,
        fecha_fin=f_fin,
        id_categoria=cat_id,
        id_inventario=cat_id,
        buscar=buscar,
        tipo_manejo=tipo_manejo,
        estado_stock=estado_stock,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        page=page,
        per_page=per_page,
        sort_by=sort_by,
        sort_dir=sort_dir
    )

@router.post("/productos/process", response_model=ProductosReportResponse, summary="Procesar Reporte de Productos desde datos Laravel")
async def process_reporte_productos(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    return procesar_reporte_productos(
        datos_productos=data.get("productos", []),
        categorias_lista=data.get("categorias_lista"),
        datos_anteriores=data.get("datos_anteriores"),
        datos_yoy=data.get("datos_yoy"),
        distribucion_talla_color=data.get("distribucion_talla_color"),
        periodo_info=data.get("periodo"),
        id_inventario=filtros.get("id_inventario") or filtros.get("id_categoria"),
        page=int(filtros.get("page", 1)),
        per_page=int(filtros.get("per_page", 15)),
        sort_by=filtros.get("sort_by", "ingresos"),
        sort_dir=filtros.get("sort_dir", "desc")
    )

@router.get("/productos/exportar", summary="Exportar Reporte de Productos")
async def exportar_reporte_productos(
    formato: FormatoExportEnum = Query(FormatoExportEnum.EXCEL),
    fecha_inicio: Optional[str] = Query(None),
    fecha_fin: Optional[str] = Query(None),
    id_categoria: Optional[int] = Query(None),
    id_inventario: Optional[int] = Query(None),
    buscar: Optional[str] = Query(None),
    tipo_manejo: Optional[str] = Query(None),
    estado_stock: Optional[str] = Query(None),
    periodo: Optional[str] = Query(None),
    fecha_desde: Optional[str] = Query(None),
    fecha_hasta: Optional[str] = Query(None),
    desde: Optional[str] = Query(None),
    hasta: Optional[str] = Query(None)
):
    f_ini = fecha_inicio or fecha_desde or desde
    f_fin = fecha_fin or fecha_hasta or hasta
    _validar_fechas(f_ini, f_fin)
    cat_id = id_categoria or id_inventario
    reporte = await obtener_reporte_productos(
        fecha_inicio=f_ini,
        fecha_fin=f_fin,
        id_categoria=cat_id,
        id_inventario=cat_id,
        buscar=buscar,
        tipo_manejo=tipo_manejo,
        estado_stock=estado_stock,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        page=1,
        per_page=5000
    )

    headers = ["ID", "Producto", "Categoría", "Stock Actual", "Stock Mínimo", "Und. Vendidas", "Ingresos (Bs)", "Utilidad (Bs)", "Margen (%)"]
    filas = [
        [
            r.id_producto,
            r.nombre,
            r.categoria,
            r.stock_actual,
            r.stock_minimo,
            r.unidades_vendidas,
            r.ingresos,
            r.utilidad,
            r.margen_pct
        ]
        for r in reporte.tabla.data
    ]

    kpis_dict = {
        "Total Catálogo": reporte.kpis.total_catalogo,
        "Stock Total": reporte.kpis.stock_total_unidades,
        "Productos Activos": int(reporte.kpis.productos_activos.valor),
        "Stock Bajo": int(reporte.kpis.stock_bajo.valor),
        "Agotados": int(reporte.kpis.productos_agotados.valor),
        "Ingresos Totales": f"Bs {reporte.kpis.ingresos_totales.valor:,.2f}",
        "Utilidad Total": f"Bs {reporte.kpis.utilidad_total.valor:,.2f}",
        "Margen Promedio": f"{reporte.kpis.margen_promedio_pct}%"
    }

    if formato in (FormatoExportEnum.EXCEL, FormatoExportEnum.XLSX):
        content = generar_excel_reporte("Reporte de Productos", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_productos.xlsx"}
        )
    elif formato == FormatoExportEnum.PDF:
        content = generar_pdf_reporte("Reporte de Productos", headers, filas, kpis_dict, reporte.periodo_legible)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_productos.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")

@router.post("/productos/exportar-process", summary="Exportar Reporte de Productos procesado")
async def exportar_process_reporte_productos(payload: Dict[str, Any] = Body(...)):
    data = payload.get("data", {})
    filtros = payload.get("filtros", {})
    formato = str(filtros.get("formato", "excel")).lower()

    reporte = procesar_reporte_productos(
        datos_productos=data.get("productos", []),
        categorias_lista=data.get("categorias_lista"),
        datos_anteriores=data.get("datos_anteriores"),
        datos_yoy=data.get("datos_yoy"),
        distribucion_talla_color=data.get("distribucion_talla_color"),
        periodo_info=data.get("periodo"),
        id_inventario=filtros.get("id_inventario") or filtros.get("id_categoria"),
        page=1,
        per_page=5000
    )

    headers = ["ID", "Producto", "Categoría", "Stock Actual", "Stock Mínimo", "Und. Vendidas", "Ingresos (Bs)", "Utilidad (Bs)", "Margen (%)"]
    filas = [
        [
            r.id_producto,
            r.nombre,
            r.categoria,
            r.stock_actual,
            r.stock_minimo,
            r.unidades_vendidas,
            r.ingresos,
            r.utilidad,
            r.margen_pct
        ]
        for r in reporte.tabla.data
    ]

    kpis_dict = {
        "Total Catálogo": reporte.kpis.total_catalogo,
        "Stock Total": reporte.kpis.stock_total_unidades,
        "Productos Activos": int(reporte.kpis.productos_activos.valor),
        "Stock Bajo": int(reporte.kpis.stock_bajo.valor),
        "Agotados": int(reporte.kpis.productos_agotados.valor),
        "Ingresos Totales": f"Bs {reporte.kpis.ingresos_totales.valor:,.2f}",
        "Utilidad Total": f"Bs {reporte.kpis.utilidad_total.valor:,.2f}",
        "Margen Promedio": f"{reporte.kpis.margen_promedio_pct}%"
    }

    if formato in ("excel", "xlsx"):
        content = generar_excel_reporte("Reporte de Productos", headers, filas, kpis_dict)
        return Response(
            content=content,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=reporte_productos.xlsx"}
        )
    elif formato == "pdf":
        content = generar_pdf_reporte("Reporte de Productos", headers, filas, kpis_dict, reporte.periodo_legible)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": "attachment; filename=reporte_productos.pdf"}
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Formato no soportado")
