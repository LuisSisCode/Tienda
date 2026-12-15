from typing import Any, Dict, List, Optional, Union
import pandas as pd
import numpy as np
from app.clients.laravel_client import LaravelClient
from app.schemas.common import PeriodoInfo, KpiMetrica, DonutItem, PaginationMeta
from app.schemas.productos import (
    ProductosReportResponse, ProductosKpis, CategoriaInfo, TopProductoItem,
    TopProductosCategorizado, AlertaStockItem, TablaProductosPaginada, ProductoTablaRow,
    KpiSimple, SaludCosteo, ProductosDonuts, DistribucionTallaColor,
    TallaDistribucionItem, ColorDistribucionItem
)

def _calc_pct_var(actual: float, anterior: Optional[float]) -> Optional[float]:
    if anterior is None or anterior == 0:
        return None
    return round(((actual - anterior) / abs(anterior)) * 100, 2)

def procesar_reporte_productos(
    datos_productos: List[Dict[str, Any]],
    categorias_lista: Optional[List[Dict[str, Any]]] = None,
    datos_anteriores: Optional[List[Dict[str, Any]]] = None,
    datos_yoy: Optional[List[Dict[str, Any]]] = None,
    distribucion_talla_color: Optional[Dict[str, Any]] = None,
    periodo_info: Optional[Dict[str, Any]] = None,
    id_inventario: Optional[int] = None,
    page: int = 1,
    per_page: int = 15,
    sort_by: str = "ingresos",
    sort_dir: str = "desc"
) -> ProductosReportResponse:
    """
    Procesa el reporte de inventario y productos calculando métricas de rotación,
    rentabilidad, utilidades y alertas de stock con Pandas.
    """
    df = pd.DataFrame(datos_productos) if datos_productos else pd.DataFrame()
    df_ant = pd.DataFrame(datos_anteriores) if datos_anteriores else pd.DataFrame()
    df_yoy = pd.DataFrame(datos_yoy) if datos_yoy else pd.DataFrame()

    p_info = PeriodoInfo(
        label=periodo_info.get("label", "Este Mes") if periodo_info else "Este Mes",
        inicio=periodo_info.get("inicio") if periodo_info else None,
        fin=periodo_info.get("fin") if periodo_info else None
    )

    cats = [
        CategoriaInfo(id_inventario=int(c.get("id_inventario", 0)), nombre=str(c.get("nombre", "")))
        for c in (categorias_lista or [])
    ]

    cat_legible = "Todas las categorías"
    if id_inventario is not None:
        for c in cats:
            if str(c.id_inventario) == str(id_inventario):
                cat_legible = c.nombre
                break

    if df.empty:
        return ProductosReportResponse(
            moneda="Bs",
            periodo=p_info,
            periodo_legible=p_info.label,
            categoria_legible=cat_legible,
            categorias_lista=cats,
            id_inventario=id_inventario,
            kpis=ProductosKpis(),
            donuts=ProductosDonuts(),
            top_productos=TopProductosCategorizado(),
            alertas_stock=[],
            tabla=TablaProductosPaginada(data=[], meta=PaginationMeta(current_page=page, per_page=per_page, total=0, last_page=1))
        )

    # Filtrar por id_inventario de forma type-safe (soporta string e integer)
    if id_inventario is not None and "id_inventario" in df.columns:
        try:
            target_id = int(id_inventario)
            df_inv_series = pd.to_numeric(df["id_inventario"], errors="coerce").fillna(0).astype(int)
            df = df[df_inv_series == target_id]
        except (ValueError, TypeError):
            df = df[df["id_inventario"].astype(str) == str(id_inventario)]

    if id_inventario is not None and not df_ant.empty and "id_inventario" in df_ant.columns:
        try:
            target_id = int(id_inventario)
            df_inv_series = pd.to_numeric(df_ant["id_inventario"], errors="coerce").fillna(0).astype(int)
            df_ant = df_ant[df_inv_series == target_id]
        except (ValueError, TypeError):
            df_ant = df_ant[df_ant["id_inventario"].astype(str) == str(id_inventario)]

    if id_inventario is not None and not df_yoy.empty and "id_inventario" in df_yoy.columns:
        try:
            target_id = int(id_inventario)
            df_inv_series = pd.to_numeric(df_yoy["id_inventario"], errors="coerce").fillna(0).astype(int)
            df_yoy = df_yoy[df_inv_series == target_id]
        except (ValueError, TypeError):
            df_yoy = df_yoy[df_yoy["id_inventario"].astype(str) == str(id_inventario)]

    # Normalizar columnas numéricas
    for num_col in ["stock_actual", "stock_minimo", "precio_venta", "precio_alquiler", "precio_compra", "unidades_vendidas", "ingresos", "utilidad"]:
        if num_col not in df.columns:
            df[num_col] = 0.0
        df[num_col] = pd.to_numeric(df[num_col], errors="coerce").fillna(0.0)

    if "categoria" not in df.columns:
        df["categoria"] = "General"
    if "tipo_manejo" not in df.columns:
        df["tipo_manejo"] = "variante"
    if "estado_stock" not in df.columns:
        df["estado_stock"] = np.where(df["stock_actual"] <= 0, "agotado", np.where(df["stock_actual"] <= df["stock_minimo"], "bajo", "normal"))

    # Margen porcentual
    df["margen_pct"] = np.where(df["ingresos"] > 0, (df["utilidad"] / df["ingresos"]) * 100, 0.0)
    df["margen_pct"] = df["margen_pct"].round(1)

    # 1. KPIs
    total_catalogo = int(len(df))
    total_stock = int(df["stock_actual"].sum())
    total_vendidas = int(df["unidades_vendidas"].sum())
    total_ingresos = float(df["ingresos"].sum())
    total_utilidad = float(df["utilidad"].sum())
    margen_prom = round((total_utilidad / total_ingresos) * 100, 1) if total_ingresos > 0 else 0.0

    stock_bajo_cnt = int(((df["stock_actual"] <= df["stock_minimo"]) & (df["stock_actual"] > 0)).sum())
    stock_agotado_cnt = int((df["stock_actual"] <= 0).sum())

    # Salud de costeo
    unidades_sin_costo = int(((df["precio_compra"] <= 0) & (df["unidades_vendidas"] > 0)).sum())
    pct_con_costo = round((1.0 - (unidades_sin_costo / max(1, total_vendidas))) * 100, 1) if total_vendidas > 0 else 100.0
    salud_costeo = SaludCosteo(
        pct_con_costo_cargado=pct_con_costo,
        unidades_sin_costo=unidades_sin_costo,
        unidades_totales=total_vendidas
    )

    # Variaciones respecto al período anterior (MoM)
    ingresos_ant, vendidas_ant, utilidad_ant, catalogo_ant = 0.0, 0, 0.0, 0
    if not df_ant.empty:
        if "ingresos" in df_ant.columns:
            ingresos_ant = float(pd.to_numeric(df_ant["ingresos"], errors="coerce").fillna(0.0).sum())
        if "unidades_vendidas" in df_ant.columns:
            vendidas_ant = int(pd.to_numeric(df_ant["unidades_vendidas"], errors="coerce").fillna(0.0).sum())
        if "utilidad" in df_ant.columns:
            utilidad_ant = float(pd.to_numeric(df_ant["utilidad"], errors="coerce").fillna(0.0).sum())
        catalogo_ant = len(df_ant)

    margen_ant = round((utilidad_ant / ingresos_ant) * 100, 1) if ingresos_ant > 0 else 0.0

    # Variaciones respecto al año anterior (YoY)
    ingresos_yoy, vendidas_yoy, catalogo_yoy = 0.0, 0, 0
    if not df_yoy.empty:
        if "ingresos" in df_yoy.columns:
            ingresos_yoy = float(pd.to_numeric(df_yoy["ingresos"], errors="coerce").fillna(0.0).sum())
        if "unidades_vendidas" in df_yoy.columns:
            vendidas_yoy = int(pd.to_numeric(df_yoy["unidades_vendidas"], errors="coerce").fillna(0.0).sum())
        catalogo_yoy = len(df_yoy)

    kpis = ProductosKpis(
        total_catalogo=total_catalogo,
        stock_total_unidades=total_stock,
        productos_activos=KpiSimple(
            valor=float(total_catalogo),
            variacion_pct=_calc_pct_var(total_catalogo, catalogo_ant if catalogo_ant > 0 else None),
            variacion_anual_pct=_calc_pct_var(total_catalogo, catalogo_yoy if catalogo_yoy > 0 else None)
        ),
        stock_bajo=KpiSimple(valor=float(stock_bajo_cnt)),
        productos_agotados=KpiSimple(valor=float(stock_agotado_cnt)),
        stock_agotado=KpiSimple(valor=float(stock_agotado_cnt)),
        unidades_vendidas=KpiMetrica(
            valor=total_vendidas,
            count=total_vendidas,
            variacion_pct=_calc_pct_var(total_vendidas, vendidas_ant),
            variacion_anual_pct=_calc_pct_var(total_vendidas, vendidas_yoy if vendidas_yoy > 0 else None)
        ),
        ingresos_totales=KpiMetrica(
            valor=round(total_ingresos, 2),
            variacion_pct=_calc_pct_var(total_ingresos, ingresos_ant),
            variacion_anual_pct=_calc_pct_var(total_ingresos, ingresos_yoy if ingresos_yoy > 0 else None)
        ),
        utilidad_total=KpiSimple(
            valor=round(total_utilidad, 2),
            variacion_pct=_calc_pct_var(total_utilidad, utilidad_ant)
        ),
        utilidad_neta=KpiSimple(
            valor=round(total_utilidad, 2),
            variacion_pct=_calc_pct_var(total_utilidad, utilidad_ant)
        ),
        margen_ponderado=KpiSimple(
            valor=margen_prom,
            variacion_pct=_calc_pct_var(margen_prom, margen_ant)
        ),
        margen_promedio=KpiSimple(
            valor=margen_prom,
            variacion_pct=_calc_pct_var(margen_prom, margen_ant)
        ),
        salud_costeo=salud_costeo,
        costeo_auditoria=salud_costeo,
        utilidad_estimada=round(total_utilidad, 2),
        margen_promedio_pct=margen_prom
    )


    # 2. Donuts (Distribución de Stock por Categoría + Tallas y Colores)
    donuts_categoria = []
    grp_cat = df.groupby("categoria")["stock_actual"].sum().reset_index().sort_values(by="stock_actual", ascending=False)
    tot_stk = float(grp_cat["stock_actual"].sum()) if not grp_cat.empty else 1.0
    for _, r in grp_cat.iterrows():
        stk = float(r["stock_actual"])
        donuts_categoria.append(DonutItem(
            nombre=str(r["categoria"]),
            categoria=str(r["categoria"]),
            monto=stk,
            percent=round((stk / tot_stk) * 100, 1)
        ))

    # Tallas y Colores desde backend o cálculo
    tallas_list = []
    colores_list = []
    if distribucion_talla_color:
        t_raw = distribucion_talla_color.get("tallas", [])
        tot_t = sum(int(it.get("count", 0)) for it in t_raw) or 1
        for it in t_raw:
            c = int(it.get("count", 0))
            tallas_list.append(TallaDistribucionItem(
                label=str(it.get("label", "")),
                count=c,
                color=it.get("color", "#6366f1"),
                percent=round((c / tot_t) * 100, 1)
            ))

        c_raw = distribucion_talla_color.get("colores", [])
        tot_c = sum(int(it.get("count", 0)) for it in c_raw) or 1
        for it in c_raw:
            cnt = int(it.get("count", 0))
            hex_val = it.get("codigo_hex") or "#6366f1"
            colores_list.append(ColorDistribucionItem(
                label=str(it.get("label", "")),
                count=cnt,
                color_hex=hex_val,
                color=hex_val,
                percent=round((cnt / tot_c) * 100, 1)
            ))

    donuts = ProductosDonuts(
        distribucion_categoria=donuts_categoria,
        distribucion_talla_color=DistribucionTallaColor(
            tallas=tallas_list,
            colores=colores_list
        )
    )

    # 3. Top Productos Multimétrica
    def _build_top_list(df_sorted: pd.DataFrame) -> List[TopProductoItem]:
        res = []
        for idx, (_, r) in enumerate(df_sorted.head(5).iterrows(), start=1):
            res.append(TopProductoItem(
                rank=idx,
                id_producto=int(r.get("id_producto", idx)),
                nombre=str(r.get("nombre", "")),
                categoria=str(r.get("categoria", "")),
                unidades=int(r.get("unidades_vendidas", 0)),
                unidades_vendidas=int(r.get("unidades_vendidas", 0)),
                ingresos=round(float(r.get("ingresos", 0.0)), 2),
                utilidad=round(float(r.get("utilidad", 0.0)), 2),
                margen_pct=float(r.get("margen_pct", 0.0)),
                tipo="venta"
            ))
        return res

    top_ingresos = _build_top_list(df.sort_values(by="ingresos", ascending=False))
    top_utilidad = _build_top_list(df.sort_values(by="utilidad", ascending=False))
    top_unidades = _build_top_list(df.sort_values(by="unidades_vendidas", ascending=False))
    top_margen = _build_top_list(df[df["ingresos"] > 0].sort_values(by="margen_pct", ascending=False))

    top_productos = TopProductosCategorizado(
        por_ingresos=top_ingresos,
        por_utilidad=top_utilidad,
        por_unidades=top_unidades,
        por_margen=top_margen
    )

    # 4. Alertas de Stock
    alertas_stock = []
    df_alertas = df[df["stock_actual"] <= df["stock_minimo"]]
    for _, r in df_alertas.iterrows():
        stk_act = int(r["stock_actual"])
        stk_min = int(r.get("stock_minimo", 0))
        est = "agotado" if stk_act <= 0 else "bajo"
        t_url = str(r["thumbnail_url"]) if pd.notna(r.get("thumbnail_url")) and str(r.get("thumbnail_url")).lower() != "nan" else None
        alertas_stock.append(AlertaStockItem(
            id_producto=int(r.get("id_producto", 0)),
            nombre=str(r.get("nombre", "")),
            stock_actual=stk_act,
            stock_minimo=stk_min,
            categoria=str(r.get("categoria", "")),
            estado_alerta=est,
            estado_stock=est,
            thumbnail_url=t_url
        ))

    # 5. Tabla Paginada
    total_filas = len(df)
    last_page = max(1, int(np.ceil(total_filas / per_page)))
    start_idx = (page - 1) * per_page
    end_idx = start_idx + per_page

    df_sorted = df.copy()
    if sort_by in df_sorted.columns:
        df_sorted = df_sorted.sort_values(by=sort_by, ascending=(sort_dir.lower() == "asc"))

    df_page = df_sorted.iloc[start_idx:end_idx]
    tabla_rows = []
    for _, r in df_page.iterrows():
        t_url = str(r["thumbnail_url"]) if pd.notna(r.get("thumbnail_url")) and str(r.get("thumbnail_url")).lower() != "nan" else None
        cb = str(r["codigo_barras"]) if pd.notna(r.get("codigo_barras")) and str(r.get("codigo_barras")).lower() != "nan" else None
        pv = float(r["precio_venta"]) if pd.notna(r.get("precio_venta")) else None
        pa = float(r["precio_alquiler"]) if pd.notna(r.get("precio_alquiler")) else None
        
        subcat = str(r.get("subcategoria", "")) if pd.notna(r.get("subcategoria")) else None
        ing_v = float(r.get("ingresos_ventas", 0.0)) if pd.notna(r.get("ingresos_ventas")) else 0.0
        ing_a = float(r.get("ingresos_alquiler", 0.0)) if pd.notna(r.get("ingresos_alquiler")) else 0.0

        tabla_rows.append(ProductoTablaRow(
            id_producto=int(r.get("id_producto", 0)),
            nombre=str(r.get("nombre", "")),
            codigo_barras=cb,
            categoria=str(r.get("categoria", "")),
            subcategoria=subcat,
            marca=str(r.get("marca", "General")),
            id_inventario=int(r.get("id_inventario", 0)) if pd.notna(r.get("id_inventario")) else None,
            tipo_manejo=str(r.get("tipo_manejo", "variante")),
            stock_actual=int(r.get("stock_actual", 0)),
            stock_minimo=int(r.get("stock_minimo", 0)),
            precio_venta=pv,
            precio_alquiler=pa,
            unidades_vendidas=int(r.get("unidades_vendidas", 0)),
            ingresos=round(float(r.get("ingresos", 0.0)), 2),
            ingresos_ventas=round(ing_v, 2),
            ingresos_alquiler=round(ing_a, 2),
            utilidad=round(float(r.get("utilidad", 0.0)), 2),
            margen_pct=float(r.get("margen_pct", 0.0)),
            estado_stock=str(r.get("estado_stock", "normal")),
            thumbnail_url=t_url,
            variantes_piezas=r.get("variantes_piezas") or []
        ))



    return ProductosReportResponse(
        moneda="Bs",
        periodo=p_info,
        periodo_legible=p_info.label,
        categoria_legible=cat_legible,
        categorias_lista=cats,
        id_inventario=id_inventario,
        kpis=kpis,
        donuts=donuts,
        top_productos=top_productos,
        alertas_stock=alertas_stock,
        tabla=TablaProductosPaginada(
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

async def obtener_reporte_productos(
    fecha_inicio: Optional[str] = None,
    fecha_fin: Optional[str] = None,
    id_categoria: Optional[int] = None,
    id_inventario: Optional[int] = None,
    buscar: Optional[str] = None,
    tipo_manejo: Optional[str] = None,
    estado_stock: Optional[str] = None,
    periodo: Optional[str] = None,
    fecha_desde: Optional[str] = None,
    fecha_hasta: Optional[str] = None,
    page: int = 1,
    per_page: int = 15,
    sort_by: str = "ingresos",
    sort_dir: str = "desc"
) -> ProductosReportResponse:
    client = LaravelClient()
    cat_id = id_categoria or id_inventario
    raw_response = await client.get_productos_raw(
        desde=fecha_inicio or fecha_desde,
        hasta=fecha_fin or fecha_hasta,
        id_categoria=cat_id,
        id_inventario=cat_id,
        buscar=buscar,
        tipo_manejo=tipo_manejo,
        estado_stock=estado_stock,
        periodo=periodo,
        fecha_desde=fecha_desde,
        fecha_hasta=fecha_hasta
    )

    datos_productos = raw_response.get("productos", raw_response.get("data", []))
    categorias_lista = raw_response.get("categorias_lista", [])
    datos_anteriores = raw_response.get("datos_anteriores")
    datos_yoy = raw_response.get("datos_yoy")
    distribucion_talla_color = raw_response.get("distribucion_talla_color")
    periodo_info = raw_response.get("periodo", {
        "label": "Personalizado" if (fecha_inicio or fecha_fin or fecha_desde or fecha_hasta) else "Este Mes",
        "inicio": fecha_inicio or fecha_desde,
        "fin": fecha_fin or fecha_hasta
    })

    return procesar_reporte_productos(
        datos_productos=datos_productos,
        categorias_lista=categorias_lista,
        datos_anteriores=datos_anteriores,
        datos_yoy=datos_yoy,
        distribucion_talla_color=distribucion_talla_color,
        periodo_info=periodo_info,
        id_inventario=cat_id,
        page=page,

        per_page=per_page,
        sort_by=sort_by,
        sort_dir=sort_dir
    )
