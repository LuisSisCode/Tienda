from typing import Any, Dict, List, Optional
import pandas as pd
import numpy as np
from app.clients.laravel_client import LaravelClient
from app.schemas.common import PeriodoInfo
from app.schemas.general import (
    GeneralReportResponse, GeneralKpis, DashboardKpiItem, RendimientoAlquileresKpi,
    EvolucionComercialItem, TopProductoResumen, DesempenoVendedorItem
)

def _calc_pct_var(actual: float, anterior: Optional[float]) -> Optional[float]:
    if anterior is None or anterior == 0:
        return None
    return round(((actual - anterior) / abs(anterior)) * 100, 2)

def procesar_reporte_general(
    datos_ventas: List[Dict[str, Any]],
    datos_alquileres: List[Dict[str, Any]],
    datos_gastos: Optional[List[Dict[str, Any]]] = None,
    datos_anteriores_ventas: Optional[List[Dict[str, Any]]] = None,
    datos_anteriores_alquileres: Optional[List[Dict[str, Any]]] = None,
    datos_anteriores_gastos: Optional[List[Dict[str, Any]]] = None,
    datos_yoy_ventas: Optional[List[Dict[str, Any]]] = None,
    datos_yoy_alquileres: Optional[List[Dict[str, Any]]] = None,
    datos_yoy_gastos: Optional[List[Dict[str, Any]]] = None,
    periodo_info: Optional[Dict[str, Any]] = None
) -> GeneralReportResponse:
    """
    Consolida la información analítica de todo el negocio (Ventas + Alquileres + Gastos)
    para el Dashboard / Resumen General Ejecutivo con soporte para variaciones MoM y YoY.
    """
    df_v = pd.DataFrame(datos_ventas) if datos_ventas else pd.DataFrame()
    df_a = pd.DataFrame(datos_alquileres) if datos_alquileres else pd.DataFrame()
    df_g = pd.DataFrame(datos_gastos) if datos_gastos else pd.DataFrame()

    df_v_ant = pd.DataFrame(datos_anteriores_ventas) if datos_anteriores_ventas else pd.DataFrame()
    df_a_ant = pd.DataFrame(datos_anteriores_alquileres) if datos_anteriores_alquileres else pd.DataFrame()
    df_g_ant = pd.DataFrame(datos_anteriores_gastos) if datos_anteriores_gastos else pd.DataFrame()

    df_v_yoy = pd.DataFrame(datos_yoy_ventas) if datos_yoy_ventas else pd.DataFrame()
    df_a_yoy = pd.DataFrame(datos_yoy_alquileres) if datos_yoy_alquileres else pd.DataFrame()
    df_g_yoy = pd.DataFrame(datos_yoy_gastos) if datos_yoy_gastos else pd.DataFrame()

    p_info = PeriodoInfo(
        label=periodo_info.get("label", "Este Mes") if periodo_info else "Este Mes",
        inicio=periodo_info.get("inicio") if periodo_info else None,
        fin=periodo_info.get("fin") if periodo_info else None
    )

    def _num_col(d: pd.DataFrame, col: str) -> pd.Series:
        if col in d.columns:
            return pd.to_numeric(d[col], errors="coerce").fillna(0.0)
        return pd.Series(0.0, index=d.index)

    def _str_col(d: pd.DataFrame, col: str, default: str = "") -> pd.Series:
        if col in d.columns:
            return d[col].astype(str)
        return pd.Series(default, index=d.index)

    # 1. Totales Ventas
    monto_ventas, count_ventas = 0.0, 0
    if not df_v.empty:
        df_v["total"] = _num_col(df_v, "total")
        df_v_val = df_v[_str_col(df_v, "estado", "completada").str.lower().isin(["completada", "devuelta", "emitido"])]
        monto_ventas = float(df_v_val["total"].sum())
        count_ventas = int(len(df_v_val))

    # 2. Totales Alquileres
    monto_alquileres, count_alquileres, count_activos = 0.0, 0, 0
    if not df_a.empty:
        df_a["total_alquiler"] = _num_col(df_a, "total_alquiler")
        df_a["multas"] = _num_col(df_a, "multa_retraso") + _num_col(df_a, "multa_danio")
        df_a_val = df_a[~_str_col(df_a, "estado", "activo").str.lower().isin(["cancelado", "cancelada"])]
        monto_alquileres = float((df_a_val["total_alquiler"] + df_a_val["multas"]).sum())
        count_alquileres = int(len(df_a_val))
        count_activos = int(len(df_a[_str_col(df_a, "estado", "activo").str.lower().isin(["activo", "en_curso"])]))

    # 3. Totales Gastos
    monto_gastos = 0.0
    if not df_g.empty:
        df_g["monto"] = _num_col(df_g, "monto")
        df_g_val = df_g[(_str_col(df_g, "tipo", "egreso").str.lower() == "egreso") & (_str_col(df_g, "clasificacion") != "retiro_personal")]
        monto_gastos = float(df_g_val["monto"].sum())

    total_ingresos = monto_ventas + monto_alquileres
    utilidad_neta = total_ingresos - monto_gastos

    # Período Anterior
    monto_ventas_ant = 0.0
    if not df_v_ant.empty:
        df_v_ant["total"] = _num_col(df_v_ant, "total")
        df_v_ant_val = df_v_ant[_str_col(df_v_ant, "estado", "completada").str.lower().isin(["completada", "devuelta", "emitido"])]
        monto_ventas_ant = float(df_v_ant_val["total"].sum())

    monto_alquileres_ant = 0.0
    if not df_a_ant.empty:
        df_a_ant["total_alquiler"] = _num_col(df_a_ant, "total_alquiler")
        df_a_ant["multas"] = _num_col(df_a_ant, "multa_retraso") + _num_col(df_a_ant, "multa_danio")
        df_a_ant_val = df_a_ant[~_str_col(df_a_ant, "estado", "activo").str.lower().isin(["cancelado", "cancelada"])]
        monto_alquileres_ant = float((df_a_ant_val["total_alquiler"] + df_a_ant_val["multas"]).sum())

    monto_gastos_ant = 0.0
    if not df_g_ant.empty:
        df_g_ant["monto"] = _num_col(df_g_ant, "monto")
        df_g_ant_val = df_g_ant[(_str_col(df_g_ant, "tipo", "egreso").str.lower() == "egreso") & (_str_col(df_g_ant, "clasificacion") != "retiro_personal")]
        monto_gastos_ant = float(df_g_ant_val["monto"].sum())

    total_ingresos_ant = monto_ventas_ant + monto_alquileres_ant
    utilidad_neta_ant = total_ingresos_ant - monto_gastos_ant

    # YoY
    monto_ventas_yoy, monto_alquileres_yoy, monto_gastos_yoy = 0.0, 0.0, 0.0
    if not df_v_yoy.empty:
        df_v_yoy["total"] = _num_col(df_v_yoy, "total")
        df_v_yoy_val = df_v_yoy[_str_col(df_v_yoy, "estado", "completada").str.lower().isin(["completada", "devuelta", "emitido"])]
        monto_ventas_yoy = float(df_v_yoy_val["total"].sum())

    if not df_a_yoy.empty:
        df_a_yoy["total_alquiler"] = _num_col(df_a_yoy, "total_alquiler")
        df_a_yoy["multas"] = _num_col(df_a_yoy, "multa_retraso") + _num_col(df_a_yoy, "multa_danio")
        df_a_yoy_val = df_a_yoy[~_str_col(df_a_yoy, "estado", "activo").str.lower().isin(["cancelado", "cancelada"])]
        monto_alquileres_yoy = float((df_a_yoy_val["total_alquiler"] + df_a_yoy_val["multas"]).sum())

    if not df_g_yoy.empty:
        df_g_yoy["monto"] = _num_col(df_g_yoy, "monto")
        df_g_yoy_val = df_g_yoy[(_str_col(df_g_yoy, "tipo", "egreso").str.lower() == "egreso") & (_str_col(df_g_yoy, "clasificacion") != "retiro_personal")]
        monto_gastos_yoy = float(df_g_yoy_val["monto"].sum())

    total_ingresos_yoy = monto_ventas_yoy + monto_alquileres_yoy
    utilidad_neta_yoy = total_ingresos_yoy - monto_gastos_yoy

    # Margen
    margen_neto = round((utilidad_neta / total_ingresos) * 100, 1) if total_ingresos > 0 else 0.0


    kpis = GeneralKpis(
        ingresos_totales=DashboardKpiItem(
            amount=round(total_ingresos, 2),
            amount_prev_year=round(total_ingresos_yoy, 2),
            trend=_calc_pct_var(total_ingresos, total_ingresos_ant),
            variacion_anual_pct=_calc_pct_var(total_ingresos, total_ingresos_yoy),
            valor=round(total_ingresos, 2),
            variacion_pct=_calc_pct_var(total_ingresos, total_ingresos_ant)
        ),
        gastos_totales=DashboardKpiItem(
            amount=round(monto_gastos, 2),
            amount_prev_year=round(monto_gastos_yoy, 2),
            trend=_calc_pct_var(monto_gastos, monto_gastos_ant),
            variacion_anual_pct=_calc_pct_var(monto_gastos, monto_gastos_yoy)
        ),
        utilidad_neta=DashboardKpiItem(
            amount=round(utilidad_neta, 2),
            amount_prev_year=round(utilidad_neta_yoy, 2),
            trend=_calc_pct_var(utilidad_neta, utilidad_neta_ant),
            variacion_anual_pct=_calc_pct_var(utilidad_neta, utilidad_neta_yoy)
        ),
        rendimiento_alquileres=RendimientoAlquileresKpi(
            amount=round(monto_alquileres, 2),
            amount_prev_year=round(monto_alquileres_yoy, 2),
            activeCount=count_activos,
            trend=_calc_pct_var(monto_alquileres, monto_alquileres_ant),
            variacion_anual_pct=_calc_pct_var(monto_alquileres, monto_alquileres_yoy)
        ),

        ingresos_ventas=DashboardKpiItem(
            amount=round(monto_ventas, 2),
            amount_prev_year=round(monto_ventas_yoy, 2),
            trend=_calc_pct_var(monto_ventas, monto_ventas_ant),
            valor=round(monto_ventas, 2),
            variacion_pct=_calc_pct_var(monto_ventas, monto_ventas_ant)
        ),
        ingresos_alquileres=DashboardKpiItem(
            amount=round(monto_alquileres, 2),
            amount_prev_year=round(monto_alquileres_yoy, 2),
            trend=_calc_pct_var(monto_alquileres, monto_alquileres_ant),
            valor=round(monto_alquileres, 2),
            variacion_pct=_calc_pct_var(monto_alquileres, monto_alquileres_ant)
        ),
        utilidad_bruta=DashboardKpiItem(
            amount=round(utilidad_neta, 2),
            trend=_calc_pct_var(utilidad_neta, utilidad_neta_ant),
            valor=round(utilidad_neta, 2)
        ),
        margen_neto_pct=margen_neto
    )

    # 4. Evolución Comercial
    evolucion_comercial = []
    slots_map: Dict[str, Dict[str, float]] = {}

    fechas_series = []
    if not df_v.empty and "fecha_hora" in df_v.columns:
        fechas_series.append(pd.to_datetime(df_v["fecha_hora"], errors="coerce"))
    if not df_a.empty and "fecha_inicio" in df_a.columns:
        fechas_series.append(pd.to_datetime(df_a["fecha_inicio"], errors="coerce"))
    if not df_g.empty and "fecha" in df_g.columns:
        fechas_series.append(pd.to_datetime(df_g["fecha"], errors="coerce"))

    all_dates = pd.concat(fechas_series).dropna() if fechas_series else pd.Series(dtype="datetime64[ns]")
    
    # Si las fechas pertenecen a un solo mes, usar granularidad diaria para graficar la curva del mes
    use_daily = False
    if not all_dates.empty:
        distinct_months = all_dates.dt.strftime("%Y-%m").unique()
        if len(distinct_months) <= 1:
            use_daily = True

    slot_fmt = "%Y-%m-%d" if use_daily else "%Y-%m"

    if not df_v.empty and "fecha_hora" in df_v.columns:
        df_v["slot"] = pd.to_datetime(df_v["fecha_hora"], errors="coerce").dt.strftime(slot_fmt)
        df_v_valid = df_v[df_v.get("estado", "completada").str.lower().isin(["completada", "devuelta", "emitido"])]
        grp_v = df_v_valid.groupby("slot")["total"].sum().to_dict()
        for s, m in grp_v.items():
            if s and not pd.isna(s):
                if s not in slots_map: slots_map[s] = {"ventas": 0.0, "alquileres": 0.0, "gastos": 0.0}
                slots_map[s]["ventas"] = float(m)

    if not df_a.empty and "fecha_inicio" in df_a.columns:
        df_a["slot"] = pd.to_datetime(df_a["fecha_inicio"], errors="coerce").dt.strftime(slot_fmt)
        df_a_valid = df_a[~df_a.get("estado", "activo").str.lower().isin(["cancelado", "cancelada"])].copy()
        if not df_a_valid.empty:
            df_a_valid["total_mes"] = df_a_valid["total_alquiler"] + df_a_valid["multas"]
            grp_a = df_a_valid.groupby("slot")["total_mes"].sum().to_dict()
            for s, m in grp_a.items():
                if s and not pd.isna(s):
                    if s not in slots_map: slots_map[s] = {"ventas": 0.0, "alquileres": 0.0, "gastos": 0.0}
                    slots_map[s]["alquileres"] = float(m)

    if not df_g.empty and "fecha" in df_g.columns:
        df_g["slot"] = pd.to_datetime(df_g["fecha"], errors="coerce").dt.strftime(slot_fmt)
        df_g_valid = df_g[(df_g.get("tipo", "egreso").str.lower() == "egreso") & (df_g.get("clasificacion") != "retiro_personal")]
        grp_g = df_g_valid.groupby("slot")["monto"].sum().to_dict()
        for s, m in grp_g.items():
            if s and not pd.isna(s):
                if s not in slots_map: slots_map[s] = {"ventas": 0.0, "alquileres": 0.0, "gastos": 0.0}
                slots_map[s]["gastos"] = float(m)

    # Slots YoY para comparativa histórica
    slots_map_yoy: Dict[str, float] = {}
    if not df_v_yoy.empty and "fecha_hora" in df_v_yoy.columns:
        df_v_yoy["slot"] = pd.to_datetime(df_v_yoy["fecha_hora"], errors="coerce").dt.strftime(slot_fmt)
        df_v_yoy_val = df_v_yoy[df_v_yoy.get("estado", "completada").str.lower().isin(["completada", "devuelta", "emitido"])]
        grp_vy = df_v_yoy_val.groupby("slot")["total"].sum().to_dict()
        for s, m in grp_vy.items():
            if s and not pd.isna(s):
                slots_map_yoy[s] = slots_map_yoy.get(s, 0.0) + float(m)

    if not df_a_yoy.empty and "fecha_inicio" in df_a_yoy.columns:
        df_a_yoy["slot"] = pd.to_datetime(df_a_yoy["fecha_inicio"], errors="coerce").dt.strftime(slot_fmt)
        df_a_yoy_val = df_a_yoy[~df_a_yoy.get("estado", "activo").str.lower().isin(["cancelado", "cancelada"])].copy()
        if not df_a_yoy_val.empty:
            df_a_yoy_val["total_mes"] = df_a_yoy_val["total_alquiler"] + df_a_yoy_val["multas"]
            grp_ay = df_a_yoy_val.groupby("slot")["total_mes"].sum().to_dict()
            for s, m in grp_ay.items():
                if s and not pd.isna(s):
                    slots_map_yoy[s] = slots_map_yoy.get(s, 0.0) + float(m)

    for slot in sorted(slots_map.keys()):
        v_m = slots_map[slot]["ventas"]
        a_m = slots_map[slot]["alquileres"]
        g_m = slots_map[slot].get("gastos", 0.0)
        tot_m = v_m + a_m
        ut_m = tot_m - g_m

        ant_m = None
        try:
            if use_daily and len(slot) >= 10:
                year, month, day = int(slot[:4]), int(slot[5:7]), int(slot[8:10])
                prev_slot = f"{year-1:04d}-{month:02d}-{day:02d}"
            else:
                year, month = int(slot[:4]), int(slot[5:7])
                prev_slot = f"{year-1:04d}-{month:02d}"
            ant_m = slots_map_yoy.get(prev_slot, None)
        except Exception:
            ant_m = None

        tot_ant = round(ant_m, 2) if ant_m is not None else None

        evolucion_comercial.append(EvolucionComercialItem(
            label=slot,
            periodo=slot,
            ventas=round(v_m, 2),
            alquileres=round(a_m, 2),
            gastos=round(g_m, 2),
            utilidad=round(ut_m, 2),
            ingresos_totales=round(tot_m, 2),
            ingresos_ventas=round(v_m, 2),
            ingresos_alquileres=round(a_m, 2),
            ingresos_totales_anterior=tot_ant,
            total_anio_anterior=tot_ant
        ))


    # 5. Top Productos Resumen (Solo ventas válidas)
    top_productos_resumen = []
    prod_map: Dict[str, Dict[str, Any]] = {}
    for _, row in (df_v_val.iterrows() if not df_v.empty and not df_v_val.empty else []):
        for it in (row.get("items") or []):
            if it.get("anulado"):
                continue
            nom = it.get("nombre", "Producto")
            sub = float(it.get("subtotal", 0.0))
            cant = int(it.get("cantidad", 1))
            if nom not in prod_map:
                prod_map[nom] = {
                    "id": it.get("id_producto", len(prod_map) + 1),
                    "nombre": nom,
                    "categoria": it.get("categoria", "General"),
                    "monto": 0.0,
                    "cantidad": 0
                }
            prod_map[nom]["monto"] += sub
            prod_map[nom]["cantidad"] += cant

    sorted_prods = sorted(prod_map.values(), key=lambda x: x["monto"], reverse=True)[:5]
    for idx, p in enumerate(sorted_prods, start=1):
        raw_pid = p.get("id")
        pid = int(float(raw_pid)) if (pd.notna(raw_pid) and raw_pid is not None and str(raw_pid).strip() not in ("", "None", "nan")) else idx
        top_productos_resumen.append(TopProductoResumen(
            id_producto=pid,
            nombre=str(p["nombre"]),
            categoria=str(p["categoria"]),
            total_ingresos=round(float(p["monto"]), 2),
            cantidad=int(p["cantidad"]),
            monto=round(float(p["monto"]), 2)
        ))


    # 6. Desempeño Vendedores (Solo transacciones válidas)
    desempeno_vendedores = []
    vend_map: Dict[str, Dict[str, Any]] = {}
    for _, row in (df_v_val.iterrows() if not df_v.empty and not df_v_val.empty else []):
        v = str(row.get("vendedor", "Vendedor")).strip() or "Vendedor"
        m = float(row.get("total", 0.0))
        raw_id = row.get("id_usuario")
        uid = int(float(raw_id)) if (pd.notna(raw_id) and raw_id is not None and str(raw_id).strip() not in ("", "None", "nan")) else (len(vend_map) + 1)
        if v not in vend_map:
            vend_map[v] = {"id": uid, "nombre": v, "ventas": 0, "alquileres": 0, "total": 0.0}
        vend_map[v]["ventas"] += 1
        vend_map[v]["total"] += m

    for _, row in (df_a_val.iterrows() if not df_a.empty and not df_a_val.empty else []):
        v = str(row.get("vendedor", "Vendedor")).strip() or "Vendedor"
        m = float(row.get("total_alquiler", 0.0)) + float(row.get("multa_retraso", 0.0) or 0.0) + float(row.get("multa_danio", 0.0) or 0.0)
        raw_id = row.get("id_usuario")
        uid = int(float(raw_id)) if (pd.notna(raw_id) and raw_id is not None and str(raw_id).strip() not in ("", "None", "nan")) else (len(vend_map) + 1)
        if v not in vend_map:
            vend_map[v] = {"id": uid, "nombre": v, "ventas": 0, "alquileres": 0, "total": 0.0}
        vend_map[v]["alquileres"] += 1
        vend_map[v]["total"] += m



    for v in sorted(vend_map.values(), key=lambda x: x["total"], reverse=True):
        desempeno_vendedores.append(DesempenoVendedorItem(
            id_usuario=int(v["id"]),
            nombre=str(v["nombre"]),
            ventas_count=int(v["ventas"]),
            alquileres_count=int(v["alquileres"]),
            total_generado=round(float(v["total"]), 2)
        ))

    return GeneralReportResponse(
        moneda="Bs",
        periodo=p_info,
        periodo_legible=p_info.label,
        usuario_exporta="Admin Giana",
        kpis=kpis,
        evolucion_comercial=evolucion_comercial,
        top_productos=top_productos_resumen,
        desempeno_vendedores=desempeno_vendedores
    )

async def obtener_reporte_general(
    fecha_inicio: Optional[str] = None,
    fecha_fin: Optional[str] = None,
    periodo: Optional[str] = None,
    fecha_desde: Optional[str] = None,
    fecha_hasta: Optional[str] = None,
    desde: Optional[str] = None,
    hasta: Optional[str] = None
) -> GeneralReportResponse:
    f_ini = fecha_inicio or fecha_desde or desde
    f_fin = fecha_fin or fecha_hasta or hasta

    client = LaravelClient()
    raw_response = await client.get_general_raw(
        desde=f_ini,
        hasta=f_fin,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta
    )

    datos_ventas = raw_response.get("ventas", [])
    datos_alquileres = raw_response.get("alquileres", [])
    datos_gastos = raw_response.get("gastos", [])
    datos_ant_v = raw_response.get("datos_anteriores_ventas")
    datos_ant_a = raw_response.get("datos_anteriores_alquileres")
    datos_ant_g = raw_response.get("datos_anteriores_gastos")
    datos_yoy_v = raw_response.get("datos_yoy_ventas")
    datos_yoy_a = raw_response.get("datos_yoy_alquileres")
    datos_yoy_g = raw_response.get("datos_yoy_gastos")

    periodo_info = raw_response.get("periodo", {
        "label": "Personalizado" if (f_ini or f_fin) else (periodo or "Este Mes"),
        "inicio": f_ini,
        "fin": f_fin
    })

    return procesar_reporte_general(
        datos_ventas=datos_ventas,
        datos_alquileres=datos_alquileres,
        datos_gastos=datos_gastos,
        datos_anteriores_ventas=datos_ant_v,
        datos_anteriores_alquileres=datos_ant_a,
        datos_anteriores_gastos=datos_ant_g,
        datos_yoy_ventas=datos_yoy_v,
        datos_yoy_alquileres=datos_yoy_a,
        datos_yoy_gastos=datos_yoy_g,
        periodo_info=periodo_info
    )

async def obtener_reporte_dashboard(
    fecha_inicio: Optional[str] = None,
    fecha_fin: Optional[str] = None,
    periodo: Optional[str] = None,
    fecha_desde: Optional[str] = None,
    fecha_hasta: Optional[str] = None,
    desde: Optional[str] = None,
    hasta: Optional[str] = None
) -> GeneralReportResponse:
    return await obtener_reporte_general(
        fecha_inicio=fecha_inicio,
        fecha_fin=fecha_fin,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta,
        desde=desde,
        hasta=hasta
    )

