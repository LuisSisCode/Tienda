from typing import Any, Dict, List, Optional
import pandas as pd
import numpy as np
import zlib
from app.clients.laravel_client import LaravelClient
from app.schemas.common import PeriodoInfo, PaginationMeta
from app.schemas.financiero import (
    FinancieroReportResponse, FinancieroKpis, KpiFinancieroMetrica,
    CapitalSnapshot, FinancieroDonuts, DonutFinancieroItem, ResumenLateral,
    EvolucionMensualPnlItem, TablaFinancieroPaginada, FinancieroTablaRow,
    MovimientoOrigen
)

CATEGORY_COLORS = [
    '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#10b981',
    '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef',
]

def _calc_pct_var(actual: float, anterior: Optional[float]) -> Optional[float]:
    if anterior is None or anterior == 0:
        return None
    return round(((actual - anterior) / abs(anterior)) * 100, 2)

def _get_color(nombre: str) -> str:
    idx = abs(zlib.crc32(nombre.encode('utf-8'))) % len(CATEGORY_COLORS)
    return CATEGORY_COLORS[idx]

def procesar_reporte_financiero(
    datos_libro_caja: List[Dict[str, Any]],
    snapshot_raw: Optional[Dict[str, Any]] = None,
    datos_anteriores: Optional[List[Dict[str, Any]]] = None,
    datos_evolucion_mensual: Optional[List[Dict[str, Any]]] = None,
    periodo_info: Optional[Dict[str, Any]] = None,
    tipo: Optional[str] = None,
    buscar: Optional[str] = None,
    page: int = 1,
    per_page: int = 15,
    sort_by: str = "fecha",
    sort_dir: str = "desc"
) -> FinancieroReportResponse:
    """
    Lógica pura con Pandas para procesar el estado de resultados (P&L), flujo de caja,
    categorización de egresos/ingresos, evolución mensual y snapshot patrimonial.
    """
    df = pd.DataFrame(datos_libro_caja) if datos_libro_caja else pd.DataFrame()
    df_ant = pd.DataFrame(datos_anteriores) if datos_anteriores else pd.DataFrame()

    p_info = PeriodoInfo(
        label=periodo_info.get("label", "Este Mes") if periodo_info else "Este Mes",
        inicio=periodo_info.get("inicio") if periodo_info else None,
        fin=periodo_info.get("fin") if periodo_info else None
    )

    # 1. Capital Snapshot
    snap = CapitalSnapshot()
    if snapshot_raw:
        snap = CapitalSnapshot(
            fecha_calculo=snapshot_raw.get("fecha_calculo"),
            saldo_liquido_caja=float(snapshot_raw.get("saldo_liquido_caja", 0.0)),
            valor_inventario_costo=float(snapshot_raw["valor_inventario_costo"]) if snapshot_raw.get("valor_inventario_costo") is not None else None,
            valor_inventario_venta=float(snapshot_raw["valor_inventario_venta"]) if snapshot_raw.get("valor_inventario_venta") is not None else None,
            capital_total_tienda=float(snapshot_raw["capital_total_tienda"]) if snapshot_raw.get("capital_total_tienda") is not None else None,
            productos_sin_costo=int(snapshot_raw.get("productos_sin_costo", 0))
        )

    if df.empty:
        return FinancieroReportResponse(
            moneda="Bs",
            periodo=p_info,
            periodo_legible=p_info.label,
            usuario_exporta="Admin Giana",
            kpis=FinancieroKpis(
                total_ingresos=KpiFinancieroMetrica(valor=0.0),
                total_gastos=KpiFinancieroMetrica(valor=0.0),
                balance_neto=KpiFinancieroMetrica(valor=0.0),
                margen_rentabilidad=KpiFinancieroMetrica(valor=0.0),
                total_retiros=KpiFinancieroMetrica(valor=0.0)
            ),
            capital_snapshot=snap,
            donuts=FinancieroDonuts(gastos_por_categoria=[], ingresos_por_origen=[]),
            resumen_lateral=ResumenLateral(total_ingresos=0.0, total_gastos=0.0, balance_neto=0.0),
            evolucion_mensual=[],
            tabla=TablaFinancieroPaginada(data=[], meta=PaginationMeta(current_page=page, per_page=per_page, total=0, last_page=1))
        )

    # Normalizar campos de DataFrame
    if "fecha" in df.columns:
        df["fecha_dt"] = pd.to_datetime(df["fecha"], errors="coerce")
    else:
        df["fecha_dt"] = pd.NaT

    if "monto" not in df.columns:
        df["monto"] = 0.0
    df["monto"] = pd.to_numeric(df["monto"], errors="coerce").fillna(0.0)

    if "tipo" not in df.columns:
        df["tipo"] = "ingreso"
    df["tipo"] = df["tipo"].str.lower()

    if "categoria" not in df.columns:
        df["categoria"] = "General"
    df["categoria"] = df["categoria"].fillna("General")

    if "clasificacion" not in df.columns:
        df["clasificacion"] = None

    # 2. Separar Ingresos, Gastos Operativos y Retiros Personales
    # Regla de negocio: Los ingresos reales no incluyen depósitos de garantía en custodia (pasivo temporal)
    is_garantia = df["categoria"].str.contains(r"garant[ií]a", case=False, na=False)
    df_ingresos = df[(df["tipo"] == "ingreso") & (~is_garantia)]
    # Regla de negocio: Gastos del negocio no incluyen retiro_personal ni devoluciones de garantía (retorno de custodia)
    df_gastos = df[(df["tipo"] == "egreso") & (df["clasificacion"] != "retiro_personal") & (~is_garantia)]
    df_retiros = df[(df["tipo"] == "egreso") & (df["clasificacion"] == "retiro_personal")]

    total_ingresos = float(df_ingresos["monto"].sum()) if not df_ingresos.empty else 0.0
    total_gastos = float(df_gastos["monto"].sum()) if not df_gastos.empty else 0.0
    total_retiros = float(df_retiros["monto"].sum()) if not df_retiros.empty else 0.0
    balance_neto = total_ingresos - total_gastos
    margen_rent = round((balance_neto / total_ingresos) * 100, 2) if total_ingresos > 0 else 0.0

    # Período Anterior
    var_ing, var_gas, var_bal, var_ret, var_mar = None, None, None, None, None
    if not df_ant.empty:
        df_ant["monto"] = pd.to_numeric(df_ant.get("monto", 0.0), errors="coerce").fillna(0.0)
        df_ant["tipo"] = df_ant.get("tipo", "ingreso").str.lower()
        if "categoria" not in df_ant.columns:
            df_ant["categoria"] = "General"
        is_garantia_ant = df_ant["categoria"].str.contains(r"garant[ií]a", case=False, na=False)
        df_ant_ing = df_ant[(df_ant["tipo"] == "ingreso") & (~is_garantia_ant)]
        df_ant_gas = df_ant[(df_ant["tipo"] == "egreso") & (df_ant.get("clasificacion") != "retiro_personal") & (~is_garantia_ant)]
        df_ant_ret = df_ant[(df_ant["tipo"] == "egreso") & (df_ant.get("clasificacion") == "retiro_personal")]

        ant_ing = float(df_ant_ing["monto"].sum())
        ant_gas = float(df_ant_gas["monto"].sum())
        ant_ret = float(df_ant_ret["monto"].sum())
        ant_bal = ant_ing - ant_gas
        ant_mar = round((ant_bal / ant_ing) * 100, 2) if ant_ing > 0 else 0.0

        var_ing = _calc_pct_var(total_ingresos, ant_ing)
        var_gas = _calc_pct_var(total_gastos, ant_gas)
        var_bal = _calc_pct_var(balance_neto, ant_bal)
        var_ret = _calc_pct_var(total_retiros, ant_ret)
        var_mar = round(margen_rent - ant_mar, 2) if ant_mar != 0.0 else None

    kpis = FinancieroKpis(
        total_ingresos=KpiFinancieroMetrica(valor=round(total_ingresos, 2), variacion_pct=var_ing),
        total_gastos=KpiFinancieroMetrica(valor=round(total_gastos, 2), variacion_pct=var_gas),
        balance_neto=KpiFinancieroMetrica(valor=round(balance_neto, 2), variacion_pct=var_bal),
        margen_rentabilidad=KpiFinancieroMetrica(valor=margen_rent, variacion_puntos=var_mar),
        total_retiros=KpiFinancieroMetrica(valor=round(total_retiros, 2), variacion_pct=var_ret)
    )

    # 3. Donuts (Gastos por Categoría e Ingresos por Origen)
    donuts_gastos = []
    if not df_gastos.empty:
        grp_gas = df_gastos.groupby("categoria").agg(monto=("monto", "sum"), count=("monto", "count")).reset_index().sort_values(by="monto", ascending=False)
        tot_g_sum = float(grp_gas["monto"].sum()) if not grp_gas.empty else 1.0
        for _, r in grp_gas.iterrows():
            nom = str(r["categoria"])
            m = round(float(r["monto"]), 2)
            c = int(r["count"])
            pct = round((m / tot_g_sum) * 100, 1) if tot_g_sum > 0 else 0.0
            donuts_gastos.append(DonutFinancieroItem(
                nombre=nom,
                name=nom,
                monto=m,
                amount=m,
                count=c,
                percent=pct,
                color=_get_color(nom)
            ))

    donuts_ingresos = []
    if not df_ingresos.empty:
        grp_ing = df_ingresos.groupby("categoria").agg(monto=("monto", "sum"), count=("monto", "count")).reset_index().sort_values(by="monto", ascending=False)
        tot_i_sum = float(grp_ing["monto"].sum()) if not grp_ing.empty else 1.0
        for _, r in grp_ing.iterrows():
            nom = str(r["categoria"])
            m = round(float(r["monto"]), 2)
            c = int(r["count"])
            pct = round((m / tot_i_sum) * 100, 1) if tot_i_sum > 0 else 0.0
            donuts_ingresos.append(DonutFinancieroItem(
                nombre=nom,
                name=nom,
                monto=m,
                amount=m,
                count=c,
                percent=pct,
                color=_get_color(nom)
            ))

    # 4. Evolución Mensual
    evolucion_mensual = []
    if datos_evolucion_mensual:
        for r in datos_evolucion_mensual:
            ing = round(float(r.get("ingresos", 0.0)), 2)
            gas = round(float(r.get("gastos", 0.0)), 2)
            gas_corr = round(float(r.get("gastos_corrientes", 0.0)), 2)
            gas_no_corr = round(float(r.get("gastos_no_corrientes", 0.0)), 2)
            ret = round(float(r.get("retiros", 0.0)), 2)
            uti_op = round(float(r.get("utilidad_operativa", ing - gas_corr)), 2)
            uti_net = round(float(r.get("utilidad_neta", ing - gas)), 2)
            bal = round(float(r.get("balance", ing - gas)), 2)
            cap = round(float(r.get("capital", bal + (snap.valor_inventario_costo or 0.0))), 2) if r.get("capital") is not None else None

            evolucion_mensual.append(EvolucionMensualPnlItem(
                mes=str(r.get("mes", "")),
                label=str(r.get("label", r.get("mes", ""))),
                ingresos=ing,
                gastos=gas,
                gastos_corrientes=gas_corr,
                gastos_no_corrientes=gas_no_corr,
                retiros=ret,
                utilidad_operativa=uti_op,
                utilidad_neta=uti_net,
                balance=bal,
                capital=cap
            ))
    elif not df.empty and df["fecha_dt"].notna().any():
        df["mes_slot"] = df["fecha_dt"].dt.strftime("%Y-%m")
        slots = sorted(df["mes_slot"].dropna().unique())
        for slot in slots:
            sub_m = df[df["mes_slot"] == slot]
            i_m = float(sub_m[sub_m["tipo"] == "ingreso"]["monto"].sum())
            g_m = float(sub_m[(sub_m["tipo"] == "egreso") & (sub_m["clasificacion"] != "retiro_personal")]["monto"].sum())
            ret_m = float(sub_m[(sub_m["tipo"] == "egreso") & (sub_m["clasificacion"] == "retiro_personal")]["monto"].sum())
            evolucion_mensual.append(EvolucionMensualPnlItem(
                mes=slot,
                label=slot,
                ingresos=round(i_m, 2),
                gastos=round(g_m, 2),
                gastos_corrientes=round(g_m, 2),
                gastos_no_corrientes=0.0,
                retiros=round(ret_m, 2),
                utilidad_operativa=round(i_m - g_m, 2),
                utilidad_neta=round(i_m - g_m, 2),
                balance=round(i_m - g_m, 2),
                capital=round((i_m - g_m) + (snap.valor_inventario_costo or 0.0), 2)
            ))


    # 5. Tabla Paginada con Filtros
    df_tabla = df.copy()
    if tipo and tipo != "todos":
        df_tabla = df_tabla[df_tabla["tipo"] == tipo.lower()]

    if buscar:
        term = buscar.strip().lower()
        df_tabla = df_tabla[
            df_tabla["descripcion"].astype(str).str.lower().str.contains(term, na=False) |
            df_tabla["categoria"].astype(str).str.lower().str.contains(term, na=False) |
            df_tabla["id_financiero"].astype(str).str.contains(term, na=False)
        ]

    total_filas = len(df_tabla)
    last_page = max(1, int(np.ceil(total_filas / per_page)))
    start_idx = (page - 1) * per_page
    end_idx = start_idx + per_page

    allowed_sorts = ["fecha", "fecha_dt", "monto", "id_financiero", "categoria", "tipo", "descripcion"]
    sort_col = sort_by if (sort_by in allowed_sorts and sort_by in df_tabla.columns) else "fecha"
    
    # Si se ordena por fecha y existe fecha_dt válida, usar fecha_dt para orden cronológico real
    if sort_col == "fecha" and "fecha_dt" in df_tabla.columns and df_tabla["fecha_dt"].notna().any():
        sort_col = "fecha_dt"

    df_tabla = df_tabla.sort_values(by=sort_col, ascending=(sort_dir.lower() == "asc"))


    df_page = df_tabla.iloc[start_idx:end_idx]
    tabla_rows = []
    for _, r in df_page.iterrows():
        id_fin = int(r.get("id_financiero", 0))
        monto = float(r.get("monto", 0.0))
        t = str(r.get("tipo", "ingreso")).lower()
        signo_m = -abs(monto) if t == "egreso" else abs(monto)

        origen = None
        id_v = r.get("id_venta")
        id_a = r.get("id_alquiler")
        if pd.notna(id_v) and id_v is not None and str(id_v).strip() not in ("", "nan", "None"):
            try:
                val_v = int(float(id_v))
                origen = MovimientoOrigen(tipo="venta", label=f"Venta #{val_v}", id=val_v)
            except (ValueError, TypeError):
                pass
        elif pd.notna(id_a) and id_a is not None and str(id_a).strip() not in ("", "nan", "None"):
            try:
                val_a = int(float(id_a))
                origen = MovimientoOrigen(tipo="alquiler", label=f"Alquiler #{val_a}", id=val_a)
            except (ValueError, TypeError):
                pass
        else:
            origen = MovimientoOrigen(tipo="directo", label="Movimiento Directo", id=None)


        f_raw = str(r.get("fecha")) if r.get("fecha") else None
        clasif_raw = r.get("clasificacion")
        clasif = str(clasif_raw) if (pd.notna(clasif_raw) and clasif_raw is not None and str(clasif_raw).lower() != "nan") else None

        tabla_rows.append(FinancieroTablaRow(
            id_financiero=id_fin,
            id=f"#FIN-{id_fin}",
            fecha=f_raw,
            fecha_formated=f_raw,
            categoria=str(r.get("categoria", "General")),
            tipo=t,
            clasificacion=clasif,
            clasificacion_faltante=(clasif is None),
            descripcion=str(r.get("descripcion", "Sin descripción")),
            monto=round(monto, 2),
            signo_monto=round(signo_m, 2),
            origen=origen
        ))


    return FinancieroReportResponse(
        moneda="Bs",
        periodo=p_info,
        periodo_legible=p_info.label,
        usuario_exporta="Admin Giana",
        kpis=kpis,
        capital_snapshot=snap,
        donuts=FinancieroDonuts(
            gastos_por_categoria=donuts_gastos,
            ingresos_por_origen=donuts_ingresos
        ),
        resumen_lateral=ResumenLateral(
            total_ingresos=round(total_ingresos, 2),
            total_gastos=round(total_gastos, 2),
            balance_neto=round(balance_neto, 2)
        ),
        evolucion_mensual=evolucion_mensual,
        tabla=TablaFinancieroPaginada(
            data=tabla_rows,
            meta=PaginationMeta(
                current_page=page,
                per_page=per_page,
                total=total_filas,
                last_page=last_page,
                from_item=start_idx + 1 if total_filas > 0 else None,
                to_item=min(end_idx, total_filas) if total_filas > 0 else None
            )
        )
    )

async def obtener_reporte_financiero(
    fecha_inicio: Optional[str] = None,
    fecha_fin: Optional[str] = None,
    tipo: Optional[str] = None,
    buscar: Optional[str] = None,
    periodo: Optional[str] = None,
    fecha_desde: Optional[str] = None,
    fecha_hasta: Optional[str] = None,
    page: int = 1,
    per_page: int = 15,
    sort_by: str = "fecha",
    sort_dir: str = "desc"
) -> FinancieroReportResponse:
    client = LaravelClient()
    raw_response = await client.get_financiero_raw(
        desde=fecha_inicio or fecha_desde,
        hasta=fecha_fin or fecha_hasta,
        tipo=tipo,
        buscar=buscar,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta
    )

    datos_libro_caja = raw_response.get("movimientos", raw_response.get("tabla", {}).get("data", []))
    snapshot_raw = raw_response.get("capital_snapshot")
    datos_anteriores = raw_response.get("datos_anteriores")
    datos_evolucion = raw_response.get("evolucion_mensual")
    periodo_info = raw_response.get("periodo", {
        "label": "Personalizado" if (fecha_inicio or fecha_fin or fecha_desde or fecha_hasta) else "Este Mes",
        "inicio": fecha_inicio or fecha_desde,
        "fin": fecha_fin or fecha_hasta
    })


    return procesar_reporte_financiero(
        datos_libro_caja=datos_libro_caja,
        snapshot_raw=snapshot_raw,
        datos_anteriores=datos_anteriores,
        datos_evolucion_mensual=datos_evolucion,
        periodo_info=periodo_info,
        tipo=tipo,
        buscar=buscar,
        page=page,
        per_page=per_page,
        sort_by=sort_by,
        sort_dir=sort_dir
    )
