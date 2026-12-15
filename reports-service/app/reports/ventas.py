from typing import Any, Dict, List, Optional
import pandas as pd
import numpy as np
from app.clients.laravel_client import LaravelClient
from app.schemas.common import PeriodoInfo, GranularidadEnum, KpiMetrica, DonutItem, CurvaTemporalItem, PaginationMeta
from app.schemas.ventas import (
    VentasReportResponse, VentasKpis, VentasDonuts, AnulacionesKpi,
    VendedorRankingItem, TablaVentasPaginada, VentaTablaRow, VentaItemDetalle
)

def _calc_pct_var(actual: float, anterior: Optional[float]) -> Optional[float]:
    if anterior is None or anterior == 0:
        return None
    return round(((actual - anterior) / abs(anterior)) * 100, 2)


def procesar_reporte_ventas(
    datos_actuales: List[Dict[str, Any]],
    datos_anteriores: Optional[List[Dict[str, Any]]] = None,
    datos_yoy: Optional[List[Dict[str, Any]]] = None,
    periodo_info: Optional[Dict[str, Any]] = None,
    granularidad: str = "dia",
    page: int = 1,
    per_page: int = 15,
    sort_by: str = "fecha_hora",
    sort_dir: str = "desc"
) -> VentasReportResponse:
    """
    Función pura con Pandas para calcular todas las métricas, KPIs, curvas temporales,
    donuts y rankings a partir de las transacciones de ventas crudas.
    """
    df = pd.DataFrame(datos_actuales) if datos_actuales else pd.DataFrame()
    df_ant = pd.DataFrame(datos_anteriores) if datos_anteriores else pd.DataFrame()
    df_yoy = pd.DataFrame(datos_yoy) if datos_yoy else pd.DataFrame()

    # 1. Periodo Info
    p_info = PeriodoInfo(
        label=periodo_info.get("label", "Período") if periodo_info else "Período",
        inicio=periodo_info.get("inicio") if periodo_info else None,
        fin=periodo_info.get("fin") if periodo_info else None
    )

    if df.empty:
        return VentasReportResponse(
            periodo=p_info,
            granularidad=GranularidadEnum(granularidad),
            kpis=VentasKpis(
                total_ventas=KpiMetrica(valor=0.0, count=0),
                ticket_promedio=KpiMetrica(valor=0.0),
                anulaciones=AnulacionesKpi(count=0, monto=0.0, percent=0.0)
            ),
            donuts=VentasDonuts(estado_ventas=[], ventas_por_categoria=[]),
            curva_temporal=[],
            ranking_vendedores=[],
            total_vendedores=0,
            tabla=TablaVentasPaginada(data=[], meta=PaginationMeta(current_page=page, per_page=per_page, total=0, last_page=1))
        )

    # Normalizar columnas necesarias
    if "fecha_hora" in df.columns:
        df["fecha_hora_dt"] = pd.to_datetime(df["fecha_hora"], errors="coerce")
    else:
        df["fecha_hora_dt"] = pd.NaT

    if "total" not in df.columns:
        df["total"] = 0.0
    df["total"] = pd.to_numeric(df["total"], errors="coerce").fillna(0.0)

    if "estado" not in df.columns:
        df["estado"] = "completada"

    # Filtrar ventas válidas (completada o devuelta para cálculos de ingresos)
    valid_estados = ["completada", "devuelta", "emitido"]
    df_valid = df[df["estado"].str.lower().isin(valid_estados)]

    # 2. KPIs Actuales
    total_monto = float(df_valid["total"].sum()) if not df_valid.empty else 0.0
    total_count = int(len(df_valid))
    ticket_prom = round(total_monto / total_count, 2) if total_count > 0 else 0.0

    # Anulaciones
    df_anuladas = df[df["estado"].str.lower().isin(["anulada", "anulado"])]
    count_anuladas = int(len(df_anuladas))
    monto_anuladas = float(df_anuladas["total"].sum()) if not df_anuladas.empty else 0.0
    total_transacciones = int(len(df))
    pct_anuladas = round((count_anuladas / total_transacciones) * 100, 2) if total_transacciones > 0 else 0.0

    # Periodo Anterior
    monto_ant, ticket_ant = 0.0, 0.0
    if not df_ant.empty and "total" in df_ant.columns:
        df_ant["total"] = pd.to_numeric(df_ant["total"], errors="coerce").fillna(0.0)
        df_ant_valid = df_ant[df_ant["estado"].str.lower().isin(valid_estados)] if "estado" in df_ant.columns else df_ant
        monto_ant = float(df_ant_valid["total"].sum())
        count_ant = int(len(df_ant_valid))
        ticket_ant = round(monto_ant / count_ant, 2) if count_ant > 0 else 0.0

    # YoY
    monto_yoy, ticket_yoy = 0.0, 0.0
    if not df_yoy.empty and "total" in df_yoy.columns:
        df_yoy["total"] = pd.to_numeric(df_yoy["total"], errors="coerce").fillna(0.0)
        df_yoy_valid = df_yoy[df_yoy["estado"].str.lower().isin(valid_estados)] if "estado" in df_yoy.columns else df_yoy
        monto_yoy = float(df_yoy_valid["total"].sum())
        count_yoy = int(len(df_yoy_valid))
        ticket_yoy = round(monto_yoy / count_yoy, 2) if count_yoy > 0 else 0.0

    # Método de pago líder
    metodo_lider, metodo_lider_monto, metodo_lider_trx = None, None, None
    if "metodo_pago" in df_valid.columns and not df_valid.empty:
        grp_pago = df_valid.groupby("metodo_pago")
        monto_por_pago = grp_pago["total"].sum().sort_values(ascending=False)
        count_por_pago = grp_pago.size().sort_values(ascending=False)
        if not monto_por_pago.empty:
            metodo_lider_monto = str(monto_por_pago.index[0])
            metodo_lider = metodo_lider_monto
        if not count_por_pago.empty:
            metodo_lider_trx = str(count_por_pago.index[0])

    kpis = VentasKpis(
        total_ventas=KpiMetrica(
            valor=round(total_monto, 2),
            valor_prev_year=round(monto_yoy, 2),
            count=total_count,
            variacion_pct=_calc_pct_var(total_monto, monto_ant),
            variacion_anual_pct=_calc_pct_var(total_monto, monto_yoy)
        ),
        ticket_promedio=KpiMetrica(
            valor=round(ticket_prom, 2),
            valor_prev_year=round(ticket_yoy, 2),
            variacion_pct=_calc_pct_var(ticket_prom, ticket_ant),
            variacion_anual_pct=_calc_pct_var(ticket_prom, ticket_yoy)
        ),
        metodo_lider=metodo_lider,
        metodo_lider_por_monto=metodo_lider_monto,
        metodo_lider_por_transacciones=metodo_lider_trx,
        anulaciones=AnulacionesKpi(
            count=count_anuladas,
            monto=round(monto_anuladas, 2),
            percent=pct_anuladas
        )
    )

    # 3. Donuts (Estado de Ventas y Categorías)
    donuts_estado = []
    labels_map = {
        "completada": "Emitidos",
        "emitido": "Emitidos",
        "anulada": "Anulados",
        "anulado": "Anulados",
        "pendiente": "Pendientes",
        "devuelta": "Devueltos"
    }
    grp_estado = df.groupby("estado").agg(count=("estado", "count"), monto=("total", "sum")).reset_index()
    total_trx_all = float(grp_estado["count"].sum()) if not grp_estado.empty else 1.0
    for _, row in grp_estado.iterrows():
        est = str(row["estado"]).lower()
        cnt = int(row["count"])
        mnt = round(float(row["monto"]), 2)
        donuts_estado.append(DonutItem(
            nombre=labels_map.get(est, est.capitalize()),
            estado=est,
            count=cnt,
            monto=mnt,
            percent=round((cnt / total_trx_all) * 100, 2)
        ))

    donuts_categoria = []
    # Procesar categorías desde los items detallados si existen
    detalles_list = []
    for _, row in df_valid.iterrows():
        items = row.get("items") or []
        for it in items:
            if not it.get("anulado", False):
                detalles_list.append({
                    "categoria": it.get("categoria", "General"),
                    "subtotal": float(it.get("subtotal", 0.0))
                })
    if detalles_list:
        df_det = pd.DataFrame(detalles_list)
        grp_cat = df_det.groupby("categoria")["subtotal"].sum().reset_index().sort_values(by="subtotal", ascending=False)
        tot_cat_monto = float(grp_cat["subtotal"].sum()) if not grp_cat.empty else 1.0
        for _, r in grp_cat.iterrows():
            m = round(float(r["subtotal"]), 2)
            donuts_categoria.append(DonutItem(
                nombre=str(r["categoria"]),
                categoria=str(r["categoria"]),
                monto=m,
                percent=round((m / tot_cat_monto) * 100, 1)
            ))

    # 4. Curva Temporal
    curva_temporal = []
    if not df_valid.empty and df_valid["fecha_hora_dt"].notna().any():
        df_ts = df_valid.copy()
        if granularidad == "hora":
            df_ts["slot"] = df_ts["fecha_hora_dt"].dt.strftime("%H:00")
        elif granularidad == "semana":
            df_ts["slot"] = df_ts["fecha_hora_dt"].dt.strftime("%Y-W%W")
        elif granularidad == "mes":
            df_ts["slot"] = df_ts["fecha_hora_dt"].dt.strftime("%Y-%m")
        else:  # dia
            df_ts["slot"] = df_ts["fecha_hora_dt"].dt.strftime("%Y-%m-%d")

        grp_time = df_ts.groupby("slot").agg(
            ventas=("total", "count"),
            monto=("total", "sum")
        ).reset_index().sort_values("slot")

        for _, r in grp_time.iterrows():
            curva_temporal.append(CurvaTemporalItem(
                label=str(r["slot"]),
                ventas=int(r["ventas"]),
                monto=round(float(r["monto"]), 2),
                ventas_anterior=None,
                monto_anterior=None
            ))

    # 5. Ranking Vendedores
    ranking_vendedores = []
    total_vendedores = 0
    if not df_valid.empty and ("vendedor" in df_valid.columns or "id_usuario" in df_valid.columns):
        vend_map: Dict[str, Dict[str, Any]] = {}
        for _, row in df_valid.iterrows():
            v = str(row.get("vendedor", "Vendedor")).strip() or "Vendedor"
            m = float(row.get("total", 0.0))
            raw_id = row.get("id_usuario")
            uid = int(float(raw_id)) if (pd.notna(raw_id) and raw_id is not None and str(raw_id).strip() not in ("", "None", "nan")) else (len(vend_map) + 1)
            if v not in vend_map:
                vend_map[v] = {"id": uid, "nombre": v, "ventas": 0, "monto": 0.0}
            vend_map[v]["ventas"] += 1
            vend_map[v]["monto"] += m

        total_vendedores = len(vend_map)
        sorted_vends = sorted(vend_map.values(), key=lambda x: x["monto"], reverse=True)[:10]
        for idx, v in enumerate(sorted_vends, start=1):
            m = round(float(v["monto"]), 2)
            ranking_vendedores.append(VendedorRankingItem(
                rank=idx,
                id_usuario=int(v["id"]),
                nombre=str(v["nombre"]),
                ventas_count=int(v["ventas"]),
                monto=m,
                percent=round((m / total_monto) * 100, 1) if total_monto > 0 else 0.0
            ))

    # 6. Tabla Paginada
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
        items_list = [
            VentaItemDetalle(
                nombre=str(it.get("nombre", "(Producto)")),
                cantidad=int(it.get("cantidad", 1)),
                precio_unitario=float(it.get("precio_unitario", 0.0)),
                subtotal=float(it.get("subtotal", 0.0)),
                anulado=bool(it.get("anulado", False))
            )
            for it in (row.get("items") or [])
        ]
        
        nb = str(row["numero_boleta"]) if pd.notna(row.get("numero_boleta")) and str(row.get("numero_boleta")).lower() != "nan" else None
        fh = str(row["fecha_hora"]) if pd.notna(row.get("fecha_hora")) and str(row.get("fecha_hora")).lower() != "nan" else None
        vend = str(row["vendedor"]) if pd.notna(row.get("vendedor")) and str(row.get("vendedor")).lower() != "nan" else None
        mp = str(row["metodo_pago"]) if pd.notna(row.get("metodo_pago")) and str(row.get("metodo_pago")).lower() != "nan" else None
        m_rec = float(row["monto_recibido"]) if pd.notna(row.get("monto_recibido")) else None
        camb = float(row["cambio"]) if pd.notna(row.get("cambio")) else None

        tabla_rows.append(VentaTablaRow(
            id_venta=int(row.get("id_venta", 0)),
            numero_boleta=nb,
            fecha_hora=fh,
            estado=str(row.get("estado", "completada")),
            total=float(row.get("total", 0.0)),
            subtotal=float(row.get("subtotal", row.get("total", 0.0))),
            descuento=float(row.get("descuento", 0.0)),
            monto_recibido=m_rec,
            cambio=camb,
            vendedor=vend,
            metodo_pago=mp,
            items=items_list
        ))


    tabla_paginada = TablaVentasPaginada(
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

    return VentasReportResponse(
        periodo=p_info,
        granularidad=GranularidadEnum(granularidad),
        kpis=kpis,
        donuts=VentasDonuts(
            estado_ventas=donuts_estado,
            ventas_por_categoria=donuts_categoria
        ),
        curva_temporal=curva_temporal,
        ranking_vendedores=ranking_vendedores,
        total_vendedores=total_vendedores,
        tabla=tabla_paginada
    )

async def obtener_reporte_ventas(
    fecha_inicio: Optional[str] = None,
    fecha_fin: Optional[str] = None,
    id_usuario: Optional[int] = None,
    id_metodo_pago: Optional[int] = None,
    estado: Optional[str] = None,
    buscar: Optional[str] = None,
    granularidad: str = "dia",
    page: int = 1,
    per_page: int = 15,
    sort_by: str = "fecha_hora",
    sort_dir: str = "desc"
) -> VentasReportResponse:
    """
    Obtiene los datos crudos de Laravel y delega en la función pura de pandas.
    """
    client = LaravelClient()
    raw_response = await client.get_ventas_raw(
        desde=fecha_inicio,
        hasta=fecha_fin,
        id_usuario=id_usuario,
        id_metodo_pago=id_metodo_pago,
        estado=estado,
        buscar=buscar
    )

    datos_actuales = raw_response.get("datos_actuales", raw_response.get("data", []))
    datos_anteriores = raw_response.get("datos_anteriores")
    datos_yoy = raw_response.get("datos_yoy")
    periodo_info = raw_response.get("periodo", {
        "label": "Personalizado" if (fecha_inicio or fecha_fin) else "Todo",
        "inicio": fecha_inicio,
        "fin": fecha_fin
    })

    return procesar_reporte_ventas(
        datos_actuales=datos_actuales,
        datos_anteriores=datos_anteriores,
        datos_yoy=datos_yoy,
        periodo_info=periodo_info,
        granularidad=granularidad,
        page=page,
        per_page=per_page,
        sort_by=sort_by,
        sort_dir=sort_dir
    )

