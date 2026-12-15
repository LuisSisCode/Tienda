from typing import Any, Dict, List, Optional
import pandas as pd
import numpy as np
from datetime import datetime
from app.clients.laravel_client import LaravelClient
from app.schemas.common import PeriodoInfo, GranularidadEnum, KpiMetrica, DonutItem, CurvaTemporalItem, PaginationMeta
from app.schemas.alquileres import (
    AlquileresReportResponse, AlquileresKpis, AlquileresDonuts, BloqueAtrasadosItem,
    ProximaDevolucionItem, TablaAlquileresPaginada, AlquilerTablaRow, AlquilerItemDetalle,
    GarantiaDetalle
)


def _calc_pct_var(actual: float, anterior: Optional[float]) -> Optional[float]:
    if anterior is None or anterior == 0:
        return None
    return round(((actual - anterior) / abs(anterior)) * 100, 2)

def _num_col(d: pd.DataFrame, col: str) -> pd.Series:
    if col in d.columns:
        return pd.to_numeric(d[col], errors="coerce").fillna(0.0)
    return pd.Series(0.0, index=d.index)

def procesar_reporte_alquileres(
    datos_actuales: List[Dict[str, Any]],
    datos_anteriores: Optional[List[Dict[str, Any]]] = None,
    datos_yoy: Optional[List[Dict[str, Any]]] = None,
    datos_garantias: Optional[List[Dict[str, Any]]] = None,
    periodo_info: Optional[Dict[str, Any]] = None,
    granularidad: str = "dia",
    page: int = 1,
    per_page: int = 15,
    sort_by: str = "fecha_inicio",
    sort_dir: str = "desc"
) -> AlquileresReportResponse:
    """
    Cálculo puro con Pandas para el módulo de analítica y reporte de Alquileres.
    """
    df = pd.DataFrame(datos_actuales) if datos_actuales else pd.DataFrame()
    df_ant = pd.DataFrame(datos_anteriores) if datos_anteriores else pd.DataFrame()

    p_info = PeriodoInfo(
        label=periodo_info.get("label", "Período") if periodo_info else "Período",
        inicio=periodo_info.get("inicio") if periodo_info else None,
        fin=periodo_info.get("fin") if periodo_info else None
    )

    if df.empty:
        return AlquileresReportResponse(
            periodo=p_info,
            granularidad=GranularidadEnum(granularidad),
            kpis=AlquileresKpis(
                activos=0,
                atrasados=0,
                devueltos=0,
                ingresos_alquiler=KpiMetrica(valor=0.0, count=0),
                ticket_promedio=KpiMetrica(valor=0.0),
                garantias_retenidas_monto=0.0,
                garantias_retenidas_count=0
            ),
            donuts=AlquileresDonuts(estado_alquileres=[], alquileres_por_categoria=[]),
            curva_temporal=[],
            bloque_atrasados=[],
            proximas_devoluciones=[],
            total_proximas_7_dias=0,
            tabla=TablaAlquileresPaginada(data=[], meta=PaginationMeta(current_page=page, per_page=per_page, total=0, last_page=1))
        )

    # Conversión de fechas y numéricos
    for col in ["fecha_inicio", "fecha_fin_prevista", "fecha_devolucion_real"]:
        if col in df.columns:
            df[f"{col}_dt"] = pd.to_datetime(df[col], errors="coerce", utc=True).dt.tz_localize(None)
        else:
            df[f"{col}_dt"] = pd.NaT

    for col in ["total_alquiler", "deposito_garantia", "multa_retraso", "multa_danio"]:
        if col not in df.columns:
            df[col] = 0.0
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)

    if "estado" not in df.columns:
        df["estado"] = "activo"

    # Filtrados
    now = pd.Timestamp.now('UTC').tz_localize(None)
    df_no_cancelados = df[~df["estado"].str.lower().isin(["cancelado", "cancelada"])]

    
    # 1. Estados instantáneos
    count_activos = int(len(df[(df["estado"].str.lower().isin(["activo", "en_curso", "entregado"])) & (df["fecha_fin_prevista_dt"] >= now)]))
    count_atrasados = int(len(df[(df["estado"].str.lower().isin(["atrasado", "retrasado"])) | ((df["estado"].str.lower().isin(["activo", "en_curso"])) & (df["fecha_fin_prevista_dt"] < now))]))
    count_devueltos = int(len(df[df["estado"].str.lower().isin(["devuelto", "finalizado"]) | df["fecha_devolucion_real_dt"].notna()]))

    # 2. Ingresos y multas
    total_ingresos = float(df_no_cancelados["total_alquiler"].sum()) if not df_no_cancelados.empty else 0.0
    total_multas = float((df_no_cancelados["multa_retraso"] + df_no_cancelados["multa_danio"]).sum()) if not df_no_cancelados.empty else 0.0

    total_count = int(len(df_no_cancelados))
    ticket_prom = round(total_ingresos / total_count, 2) if total_count > 0 else 0.0

    # Período anterior
    monto_ant, ticket_ant = 0.0, 0.0
    if not df_ant.empty and "total_alquiler" in df_ant.columns:
        df_ant["total_alquiler"] = pd.to_numeric(df_ant["total_alquiler"], errors="coerce").fillna(0.0)
        df_ant_valid = df_ant[~df_ant["estado"].str.lower().isin(["cancelado", "cancelada"])] if "estado" in df_ant.columns else df_ant
        monto_ant = float(df_ant_valid["total_alquiler"].sum())
        count_ant = int(len(df_ant_valid))
        ticket_ant = round(monto_ant / count_ant, 2) if count_ant > 0 else 0.0

    # YoY
    monto_yoy, ticket_yoy = 0.0, 0.0
    if datos_yoy:
        df_yoy = pd.DataFrame(datos_yoy)
        if not df_yoy.empty and "total_alquiler" in df_yoy.columns:
            df_yoy["total_alquiler"] = pd.to_numeric(df_yoy["total_alquiler"], errors="coerce").fillna(0.0)
            df_yoy_valid = df_yoy[~df_yoy.get("estado", "activo").str.lower().isin(["cancelado", "cancelada"])]
            monto_yoy = float(df_yoy_valid["total_alquiler"].sum())
            count_yoy = int(len(df_yoy_valid))
            ticket_yoy = round(monto_yoy / count_yoy, 2) if count_yoy > 0 else 0.0

    # Garantías Retenidas
    garantias_monto, garantias_count = 0.0, 0
    if datos_garantias:
        df_gar = pd.DataFrame(datos_garantias)
        if not df_gar.empty and "monto" in df_gar.columns:
            garantias_monto = float(pd.to_numeric(df_gar["monto"], errors="coerce").fillna(0.0).sum())
            garantias_count = int(len(df_gar))
    else:
        df_retenidas = df[df["estado"].str.lower().isin(["activo", "en_curso", "atrasado"])]
        garantias_monto = float(df_retenidas["deposito_garantia"].sum()) if not df_retenidas.empty else 0.0
        garantias_count = int(len(df_retenidas))

    kpis = AlquileresKpis(
        activos=count_activos,
        atrasados=count_atrasados,
        devueltos=count_devueltos,
        ingresos_alquiler=KpiMetrica(
            valor=round(total_ingresos, 2),
            valor_prev_year=round(monto_yoy, 2),
            count=total_count,
            variacion_pct=_calc_pct_var(total_ingresos, monto_ant),
            variacion_anual_pct=_calc_pct_var(total_ingresos, monto_yoy)
        ),
        ingresos_multas=round(total_multas, 2),
        ticket_promedio=KpiMetrica(
            valor=round(ticket_prom, 2),
            valor_prev_year=round(ticket_yoy, 2),
            variacion_pct=_calc_pct_var(ticket_prom, ticket_ant),
            variacion_anual_pct=_calc_pct_var(ticket_prom, ticket_yoy)
        ),
        garantias_retenidas_monto=round(garantias_monto, 2),
        garantias_retenidas_count=garantias_count
    )


    # 3. Donuts
    donuts_estado = []
    labels_map = {
        "activo": "Activos",
        "en_curso": "En Curso",
        "devuelto": "Devueltos",
        "atrasado": "Atrasados",
        "cancelado": "Cancelados",
        "reservado": "Reservados"
    }
    grp_est = df.groupby("estado").agg(count=("estado", "count"), monto=("total_alquiler", "sum")).reset_index()
    tot_all = float(grp_est["count"].sum()) if not grp_est.empty else 1.0
    for _, row in grp_est.iterrows():
        est = str(row["estado"]).lower()
        c = int(row["count"])
        m = round(float(row["monto"]), 2)
        donuts_estado.append(DonutItem(
            nombre=labels_map.get(est, est.capitalize()),
            estado=est,
            count=c,
            monto=m,
            percent=round((c / tot_all) * 100, 2)
        ))

    donuts_categoria = []
    detalles_list = []
    for _, row in df_no_cancelados.iterrows():
        items = row.get("items") or []
        for it in items:
            detalles_list.append({
                "categoria": it.get("categoria", "General"),
                "subtotal": float(it.get("subtotal", 0.0))
            })
    if detalles_list:
        df_det = pd.DataFrame(detalles_list)
        grp_cat = df_det.groupby("categoria")["subtotal"].sum().reset_index().sort_values(by="subtotal", ascending=False)
        tot_cat = float(grp_cat["subtotal"].sum()) if not grp_cat.empty else 1.0
        for _, r in grp_cat.iterrows():
            m = round(float(r["subtotal"]), 2)
            donuts_categoria.append(DonutItem(
                nombre=str(r["categoria"]),
                categoria=str(r["categoria"]),
                monto=m,
                percent=round((m / tot_cat) * 100, 1)
            ))

    donuts_garantia = []
    if datos_garantias:
        df_gar = pd.DataFrame(datos_garantias)
        if not df_gar.empty and "tipo_garantia" in df_gar.columns:
            grp_g = df_gar.groupby("tipo_garantia").agg(
                count=("tipo_garantia", "count"),
                monto=("monto", "sum")
            ).reset_index()
            tot_g = float(grp_g["monto"].sum()) if not grp_g.empty else 1.0
            for _, r in grp_g.iterrows():
                t = str(r["tipo_garantia"])
                m = round(float(r["monto"]), 2)
                c = int(r["count"])
                t_label = "Efectivo" if "efectivo" in t.lower() else ("Prenda / DNI" if "prenda" in t.lower() or "identidad" in t.lower() else t.capitalize())
                donuts_garantia.append(DonutItem(
                    nombre=t_label,
                    categoria=t,
                    count=c,
                    monto=m,
                    percent=round((m / tot_g) * 100, 2) if tot_g > 0 else 0.0
                ))

    # 4. Curva Temporal
    curva_temporal = []
    if not df_no_cancelados.empty and df_no_cancelados["fecha_inicio_dt"].notna().any():
        df_ts = df_no_cancelados.copy()
        df_ts["multas_tot"] = _num_col(df_ts, "multa_retraso") + _num_col(df_ts, "multa_danio")
        df_ts["es_atrasado"] = df_ts["estado"].astype(str).str.lower().isin(["atrasado", "retrasado"]).astype(int)

        if granularidad == "semana":
            df_ts["slot"] = df_ts["fecha_inicio_dt"].dt.strftime("%Y-W%W")
        elif granularidad == "mes":
            df_ts["slot"] = df_ts["fecha_inicio_dt"].dt.strftime("%Y-%m")
        else:
            df_ts["slot"] = df_ts["fecha_inicio_dt"].dt.strftime("%Y-%m-%d")

        grp_t = df_ts.groupby("slot").agg(
            alquileres=("total_alquiler", "count"),
            monto=("total_alquiler", "sum"),
            multas=("multas_tot", "sum"),
            atrasados=("es_atrasado", "sum")
        ).reset_index().sort_values("slot")

        for _, r in grp_t.iterrows():
            curva_temporal.append(CurvaTemporalItem(
                label=str(r["slot"]),
                alquileres=int(r["alquileres"]),
                monto=round(float(r["monto"]), 2),
                multas=round(float(r["multas"]), 2),
                atrasados=int(r["atrasados"])
            ))

    # 5. Bloque Atrasados
    bloque_atrasados = []
    df_atr = df[(df["estado"].str.lower().isin(["atrasado", "retrasado"])) | ((df["estado"].str.lower().isin(["activo", "en_curso"])) & (df["fecha_fin_prevista_dt"] < now))]
    for _, r in df_atr.iterrows():
        dias_ret = int((now - r["fecha_fin_prevista_dt"]).days) if pd.notna(r["fecha_fin_prevista_dt"]) else 0
        mora = float(r.get("multa_retraso", 0.0))
        if mora == 0 and dias_ret > 0:
            mora = dias_ret * 20.0  # Tarifa fallback
        items_atr = r.get("items") or []
        prod_atr = str(items_atr[0].get("nombre", "Prenda de Alquiler")) if items_atr else "Prenda de Alquiler"
        cr = str(r["codigo_reserva"]) if pd.notna(r.get("codigo_reserva")) and str(r.get("codigo_reserva")).lower() != "nan" else None
        cl = str(r["cliente"]) if pd.notna(r.get("cliente")) and str(r.get("cliente")).lower() != "nan" else None
        tel = str(r["telefono"]) if pd.notna(r.get("telefono")) and str(r.get("telefono")).lower() != "nan" else None
        ffp = str(r["fecha_fin_prevista"]) if pd.notna(r.get("fecha_fin_prevista")) and str(r.get("fecha_fin_prevista")).lower() != "nan" else None

        bloque_atrasados.append(BloqueAtrasadosItem(
            id_alquiler=int(r.get("id_alquiler", 0)),
            codigo_reserva=cr,
            cliente=cl,
            telefono=tel,
            producto=prod_atr,
            fecha_fin_prevista=ffp,
            dias_retraso=max(0, dias_ret),
            mora_acumulada=round(mora, 2)
        ))

    # 6. Próximas Devoluciones (próximos 7 días)
    proximas_devoluciones = []
    in_7_days = now + pd.Timedelta(days=7)
    df_prox = df[(df["fecha_fin_prevista_dt"] >= now) & (df["fecha_fin_prevista_dt"] <= in_7_days) & (~df["estado"].str.lower().isin(["devuelto", "cancelado"]))]
    for _, r in df_prox.iterrows():
        prendas = [str(it.get("nombre", "Prenda")) for it in (r.get("items") or [])]
        cr = str(r["codigo_reserva"]) if pd.notna(r.get("codigo_reserva")) and str(r.get("codigo_reserva")).lower() != "nan" else None
        cl = str(r["cliente"]) if pd.notna(r.get("cliente")) and str(r.get("cliente")).lower() != "nan" else None
        tel = str(r["telefono"]) if pd.notna(r.get("telefono")) and str(r.get("telefono")).lower() != "nan" else None
        fdp = str(r["fecha_fin_prevista"]) if pd.notna(r.get("fecha_fin_prevista")) and str(r.get("fecha_fin_prevista")).lower() != "nan" else None

        proximas_devoluciones.append(ProximaDevolucionItem(
            id_alquiler=int(r.get("id_alquiler", 0)),
            codigo_reserva=cr,
            cliente=cl,
            telefono=tel,
            fecha_devolucion_prevista=fdp,
            prendas=prendas
        ))



    # 7. Tabla Paginada
    total_filas = len(df)
    last_page = max(1, int(np.ceil(total_filas / per_page)))
    start_idx = (page - 1) * per_page
    end_idx = start_idx + per_page

    df_sorted = df.copy()
    if sort_by in df_sorted.columns:
        df_sorted = df_sorted.sort_values(by=sort_by, ascending=(sort_dir.lower() == "asc"))

    df_page = df_sorted.iloc[start_idx:end_idx]
    tabla_rows = []
    for _, row in df_page.iterrows():
        gar_raw = row.get("garantia") or {}
        gar_obj = None
        if isinstance(gar_raw, dict) and gar_raw:
            gar_obj = GarantiaDetalle(
                tipo=str(gar_raw.get("tipo", "efectivo")),
                monto=float(gar_raw.get("monto", row.get("deposito_garantia", 0.0))),
                devuelto=bool(gar_raw.get("devuelto", False))
            )
        elif row.get("deposito_garantia"):
            gar_obj = GarantiaDetalle(
                tipo="efectivo",
                monto=float(row.get("deposito_garantia", 0.0)),
                devuelto=False
            )

        items_list = [
            AlquilerItemDetalle(
                nombre=it.get("nombre", "(Prenda)"),
                codigo_prenda=it.get("codigo_prenda"),
                categoria=it.get("categoria", "General"),
                precio_unitario=float(it.get("precio_unitario", 0.0)),
                subtotal=float(it.get("subtotal", 0.0)),
                condicion_entrega=it.get("condicion_entrega", "Normal"),
                condicion_devolucion=it.get("condicion_devolucion", "-")
            )
            for it in (row.get("items") or [])
        ]
        cr = str(row["codigo_reserva"]) if pd.notna(row.get("codigo_reserva")) and str(row.get("codigo_reserva")).lower() != "nan" else None
        cl = str(row["cliente"]) if pd.notna(row.get("cliente")) and str(row.get("cliente")).lower() != "nan" else None
        tel = str(row["telefono"]) if pd.notna(row.get("telefono")) and str(row.get("telefono")).lower() != "nan" else None
        vend = str(row["vendedor"]) if pd.notna(row.get("vendedor")) and str(row.get("vendedor")).lower() != "nan" else None
        fi = str(row["fecha_inicio"]) if pd.notna(row.get("fecha_inicio")) and str(row.get("fecha_inicio")).lower() != "nan" else None
        ffp = str(row["fecha_fin_prevista"]) if pd.notna(row.get("fecha_fin_prevista")) and str(row.get("fecha_fin_prevista")).lower() != "nan" else None
        fdr = str(row["fecha_devolucion_real"]) if pd.notna(row.get("fecha_devolucion_real")) and str(row.get("fecha_devolucion_real")).lower() != "nan" else None

        tabla_rows.append(AlquilerTablaRow(
            id_alquiler=int(row.get("id_alquiler", 0)),
            codigo_reserva=cr,
            cliente=cl,
            telefono=tel,
            fecha_inicio=fi,
            fecha_fin_prevista=ffp,
            fecha_devolucion_real=fdr,
            estado=str(row.get("estado", "activo")),
            total_alquiler=float(row.get("total_alquiler", 0.0)),
            deposito_garantia=float(row.get("deposito_garantia", 0.0)),
            multa_retraso=float(row.get("multa_retraso", 0.0)),
            multa_danio=float(row.get("multa_danio", 0.0)),
            vendedor=vend,
            garantia=gar_obj,
            items=items_list
        ))


    return AlquileresReportResponse(
        periodo=p_info,
        granularidad=GranularidadEnum(granularidad),
        kpis=kpis,
        donuts=AlquileresDonuts(
            estado_alquileres=donuts_estado,
            alquileres_por_categoria=donuts_categoria,
            tipo_garantia=donuts_garantia
        ),
        curva_temporal=curva_temporal,
        bloque_atrasados=bloque_atrasados,
        proximas_devoluciones=proximas_devoluciones,
        total_proximas_7_dias=len(proximas_devoluciones),
        tabla=TablaAlquileresPaginada(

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

async def obtener_reporte_alquileres(
    fecha_inicio: Optional[str] = None,
    fecha_fin: Optional[str] = None,
    id_usuario: Optional[int] = None,
    estado: Optional[str] = None,
    buscar: Optional[str] = None,
    periodo: Optional[str] = None,
    fecha_desde: Optional[str] = None,
    fecha_hasta: Optional[str] = None,
    desde: Optional[str] = None,
    hasta: Optional[str] = None,
    granularidad: str = "dia",
    page: int = 1,
    per_page: int = 15,
    sort_by: str = "fecha_inicio",
    sort_dir: str = "desc"
) -> AlquileresReportResponse:
    f_ini = fecha_inicio or fecha_desde or desde
    f_fin = fecha_fin or fecha_hasta or hasta

    client = LaravelClient()
    raw_response = await client.get_alquileres_raw(
        desde=f_ini,
        hasta=f_fin,
        id_usuario=id_usuario,
        estado=estado,
        buscar=buscar,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta
    )

    datos_actuales = raw_response.get("datos_actuales", raw_response.get("data", []))
    datos_anteriores = raw_response.get("datos_anteriores")
    datos_yoy = raw_response.get("datos_yoy")
    datos_garantias = raw_response.get("garantias")
    periodo_info = raw_response.get("periodo", {
        "label": "Personalizado" if (f_ini or f_fin) else (periodo or "Todo"),
        "inicio": f_ini,
        "fin": f_fin
    })

    return procesar_reporte_alquileres(
        datos_actuales=datos_actuales,
        datos_anteriores=datos_anteriores,
        datos_yoy=datos_yoy,
        datos_garantias=datos_garantias,
        periodo_info=periodo_info,
        granularidad=granularidad,
        page=page,
        per_page=per_page,
        sort_by=sort_by,
        sort_dir=sort_dir
    )

