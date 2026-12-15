use laravel::http::StatusCode;
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde_json::{Value, json};

use crate::services::pdf::render_lines_pdf;

#[derive(Default)]
#[laravel::query]
pub struct ReporteFilters {
    pub fecha_inicio: Option<String>,
    pub fecha_fin: Option<String>,
    pub periodo: Option<String>,
    pub formato: Option<String>,
}

fn csv_escape(cell: &str) -> String {
    if cell.contains(',') || cell.contains('"') || cell.contains('\n') {
        format!("\"{}\"", cell.replace('"', "\"\""))
    } else {
        cell.to_string()
    }
}

fn csv_response(filename: &str, headers: &[&str], rows: &[Vec<String>]) -> Response {
    let mut csv = String::from("\u{FEFF}");
    csv.push_str(&headers.iter().map(|h| csv_escape(h)).collect::<Vec<_>>().join(","));
    csv.push('\n');
    for row in rows {
        csv.push_str(&row.iter().map(|c| csv_escape(c)).collect::<Vec<_>>().join(","));
        csv.push('\n');
    }
    let disposition = format!("attachment; filename=\"{filename}\"");
    Response::new((
        StatusCode::OK,
        [
            ("content-type", "text/csv; charset=utf-8"),
            ("content-disposition", disposition.as_str()),
        ],
        csv.into_bytes(),
    ))
}

fn pdf_response(filename: &str, title: &str, lines: &[String]) -> Response {
    let bytes = render_lines_pdf(title, lines);
    let disposition = format!("attachment; filename=\"{filename}\"");
    Response::new((
        StatusCode::OK,
        [
            ("content-type", "application/pdf"),
            ("content-disposition", disposition.as_str()),
        ],
        bytes,
    ))
}

fn parse_ymd_seconds(s: &str, end_of_day: bool) -> Option<i64> {
    let date_part = s.trim().get(..10)?;
    let mut parts = date_part.split('-');
    let y: i64 = parts.next()?.parse().ok()?;
    let m: i64 = parts.next()?.parse().ok()?;
    let d: i64 = parts.next()?.parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    // Howard Hinnant civil-from-days / days-from-civil
    let y_adj = if m <= 2 { y - 1 } else { y };
    let era = y_adj.div_euclid(400);
    let yoe = y_adj.rem_euclid(400);
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + doe - 719_468;
    let base = days * 86_400 + 4 * 3600; // America/La_Paz UTC-4 -> UTC
    Some(if end_of_day { base + 86_399 } else { base })
}

fn resolve_date_bounds(filters: &ReporteFilters) -> (Option<i64>, Option<i64>) {
    let mut start = filters
        .fecha_inicio
        .as_deref()
        .and_then(|s| parse_ymd_seconds(s, false));
    let mut end = filters.fecha_fin.as_deref().and_then(|s| parse_ymd_seconds(s, true));

    if start.is_none()
        && let Some(ref periodo) = filters.periodo
    {
        let now_ts: Timestamp = laravel::now().into();
        let now_s = now_ts.as_second();
        let today_start = now_s - (now_s - 4 * 3600).rem_euclid(86_400);
        let days_back = match periodo.trim().to_lowercase().as_str() {
            "hoy" => Some(0),
            "semana" => Some(7),
            "mes" => Some(30),
            "trimestre" => Some(90),
            "anio" | "año" => Some(365),
            _ => None,
        };
        if let Some(d) = days_back {
            start = Some(today_start - d * 86_400);
            if end.is_none() {
                end = Some(now_s);
            }
        }
    }

    (start, end)
}

fn in_bounds(ts: Timestamp, start: Option<i64>, end: Option<i64>) -> bool {
    let s = ts.as_second();
    start.is_none_or(|lo| s >= lo) && end.is_none_or(|hi| s <= hi)
}

use crate::models::{
    Auditoria, Caja, CategoriaFinanciero, CategoriaInventario, Cliente, DetalleVenta, Devolucion, MovimientoCaja,
    MovimientoFinanciero, Producto, Usuario, Venta,
};

async fn compute_resumen_datos() -> laravel::Result<Value> {
    let ventas = Venta::query().filter(Venta::estado.eq("completada")).get().await?;
    let devoluciones = Devolucion::all().await?;
    let productos = Producto::all().await?;
    let clientes = Cliente::all().await?;
    let caja_abierta = Caja::first_where(Caja::estado.eq("abierta")).await?;

    let mut total_ventas = Decimal::from(0);
    for v in &ventas {
        total_ventas += v.total.clone();
    }
    let mut total_devoluciones = Decimal::from(0);
    for d in &devoluciones {
        total_devoluciones += d.monto_reembolso.clone();
    }
    let ventas_netas = total_ventas.clone() - total_devoluciones.clone();

    let productos_activos = productos.iter().filter(|p| p.activo).count();
    let stock_bajo = productos
        .iter()
        .filter(|p| p.activo && p.stock_actual <= p.stock_minimo)
        .count();

    Ok(json!({
        "ventas_totales": total_ventas,
        "cantidad_ventas": ventas.len(),
        "total_devoluciones": total_devoluciones,
        "ventas_netas": ventas_netas,
        "productos_activos": productos_activos,
        "productos_stock_bajo": stock_bajo,
        "total_clientes": clientes.len(),
        "caja_abierta": caja_abierta.is_some(),
    }))
}

pub async fn dashboard() -> laravel::Result<Json<Value>> {
    Ok(Json(json!({
        "success": true,
        "data": compute_resumen_datos().await?,
    })))
}

pub async fn resumen_general() -> laravel::Result<Json<Value>> {
    Ok(Json(json!({
        "success": true,
        "data": compute_resumen_datos().await?,
    })))
}

pub async fn tendencias(Query(filters): Query<ReporteFilters>) -> laravel::Result<Json<Value>> {
    let (start, end) = resolve_date_bounds(&filters);
    let ventas = Venta::query()
        .filter(Venta::estado.eq("completada"))
        .order_by(Venta::fecha_hora.desc())
        .limit(100)
        .get()
        .await?;

    let series: Vec<Value> = ventas
        .into_iter()
        .filter(|v| in_bounds(v.fecha_hora, start, end))
        .map(|v| {
            json!({
                "id_venta": v.id_venta,
                "fecha": v.fecha_hora.to_string(),
                "total": v.total,
            })
        })
        .collect();

    Ok(Json(json!({
        "success": true,
        "data": series,
    })))
}

pub async fn compute_reporte_ventas_json(filters: &ReporteFilters) -> laravel::Result<Value> {
    let (start, end) = resolve_date_bounds(filters);
    let ventas: Vec<Venta> = Venta::query()
        .order_by(Venta::id_venta.desc())
        .get()
        .await?
        .into_iter()
        .filter(|v| in_bounds(v.fecha_hora, start, end))
        .collect();
    let completadas: Vec<&Venta> = ventas.iter().filter(|v| v.estado == "completada").collect();
    let anuladas = ventas.iter().filter(|v| v.estado == "anulada").count();

    let mut total = Decimal::from(0);
    for v in &completadas {
        total += v.total.clone();
    }

    Ok(json!({
        "success": true,
        "data": {
            "total_ventas": total,
            "cantidad_completadas": completadas.len(),
            "cantidad_anuladas": anuladas,
            "ventas": ventas,
        },
    }))
}

pub async fn reporte_ventas(Query(filters): Query<ReporteFilters>) -> laravel::Result<Response> {
    let fmt = filters
        .formato
        .as_deref()
        .map(str::trim)
        .unwrap_or("json")
        .to_lowercase();

    if matches!(fmt.as_str(), "csv" | "excel" | "pdf") {
        let (start, end) = resolve_date_bounds(&filters);
        let ventas: Vec<Venta> = Venta::query()
            .order_by(Venta::id_venta.desc())
            .get()
            .await?
            .into_iter()
            .filter(|v| in_bounds(v.fecha_hora, start, end))
            .collect();

        if fmt == "pdf" {
            let lines: Vec<String> = ventas
                .iter()
                .take(40)
                .map(|v| {
                    format!(
                        "#{} | {} | Bs {} | {}",
                        v.numero_boleta, v.estado, v.total, v.fecha_hora
                    )
                })
                .collect();
            return Ok(pdf_response("reporte-ventas.pdf", "Reporte de Ventas", &lines));
        }

        let rows: Vec<Vec<String>> = ventas
            .iter()
            .map(|v| {
                vec![
                    v.numero_boleta.to_string(),
                    v.razon_social.clone().unwrap_or_default(),
                    v.total.to_string(),
                    v.estado.clone(),
                    v.fecha_hora.to_string(),
                ]
            })
            .collect();
        return Ok(csv_response(
            "reporte-ventas.csv",
            &["Boleta", "Cliente", "Total", "Estado", "Fecha"],
            &rows,
        ));
    }

    Ok(Response::new(Json(compute_reporte_ventas_json(&filters).await?)))
}

pub async fn desempeno_ventas(Query(filters): Query<ReporteFilters>) -> laravel::Result<Json<Value>> {
    let (start, end) = resolve_date_bounds(&filters);
    let usuarios = Usuario::all().await?;
    let ventas: Vec<Venta> = Venta::query()
        .filter(Venta::estado.eq("completada"))
        .get()
        .await?
        .into_iter()
        .filter(|v| in_bounds(v.fecha_hora, start, end))
        .collect();

    let por_vendedor: Vec<Value> = usuarios
        .into_iter()
        .filter_map(|u| {
            let user_ventas: Vec<&Venta> = ventas.iter().filter(|v| v.id_usuario == u.id_usuario).collect();
            if user_ventas.is_empty() {
                return None;
            }
            let mut total = Decimal::from(0);
            for v in &user_ventas {
                total += v.total.clone();
            }
            Some(json!({
                "id_usuario": u.id_usuario,
                "nombre": format!("{} {}", u.nombre, u.apellidos),
                "cantidad_ventas": user_ventas.len(),
                "total_vendido": total,
            }))
        })
        .collect();

    Ok(Json(json!({
        "success": true,
        "data": por_vendedor,
    })))
}

pub async fn reporte_productos() -> laravel::Result<Json<Value>> {
    let productos = Producto::query().order_by(Producto::id_producto.desc()).get().await?;
    let detalles = DetalleVenta::query()
        .filter(DetalleVenta::anulado.eq(false))
        .get()
        .await?;

    let items: Vec<Value> = productos
        .into_iter()
        .map(|p| {
            let unidades_vendidas: i32 = detalles
                .iter()
                .filter(|d| d.id_producto == p.id_producto)
                .map(|d| d.cantidad)
                .sum();
            let mut ingresos = Decimal::from(0);
            for d in detalles.iter().filter(|d| d.id_producto == p.id_producto) {
                ingresos += d.subtotal.clone();
            }
            json!({
                "id_producto": p.id_producto,
                "nombre": p.nombre_p,
                "stock_actual": p.stock_actual,
                "stock_minimo": p.stock_minimo,
                "stock_bajo": p.stock_actual <= p.stock_minimo,
                "unidades_vendidas": unidades_vendidas,
                "ingresos": ingresos,
            })
        })
        .collect();

    Ok(Json(json!({
        "success": true,
        "data": items,
    })))
}

pub async fn reporte_categorias() -> laravel::Result<Json<Value>> {
    let categorias = CategoriaInventario::all().await?;
    let productos = Producto::all().await?;

    let data: Vec<Value> = categorias
        .into_iter()
        .map(|c| {
            let count = productos.iter().filter(|p| p.id_categoria == c.id_categoria).count();
            let stock_total: i32 = productos
                .iter()
                .filter(|p| p.id_categoria == c.id_categoria)
                .map(|p| p.stock_actual)
                .sum();
            json!({
                "id_categoria": c.id_categoria,
                "nombre": c.nombre,
                "cantidad_productos": count,
                "stock_total": stock_total,
            })
        })
        .collect();

    Ok(Json(json!({
        "success": true,
        "data": data,
    })))
}

pub async fn reporte_inventario() -> laravel::Result<Json<Value>> {
    let productos = Producto::all().await?;
    let mut valor_inventario = Decimal::from(0);
    let mut stock_total: i64 = 0;
    let mut stock_bajo = Vec::new();

    for p in productos {
        stock_total += i64::from(p.stock_actual);
        let costo = p.precio_compra.clone().unwrap_or_else(|| p.precio_venta_base.clone());
        valor_inventario += costo * Decimal::from(p.stock_actual);
        if p.stock_actual <= p.stock_minimo {
            stock_bajo.push(json!({
                "id_producto": p.id_producto,
                "nombre": p.nombre_p,
                "stock_actual": p.stock_actual,
                "stock_minimo": p.stock_minimo,
            }));
        }
    }

    Ok(Json(json!({
        "success": true,
        "data": {
            "stock_total": stock_total,
            "valor_estimado": valor_inventario,
            "alertas_stock_bajo": stock_bajo,
        },
    })))
}

pub async fn reporte_clientes() -> laravel::Result<Json<Value>> {
    let clientes = Cliente::query().order_by(Cliente::id_cliente.desc()).get().await?;
    let activos = clientes.iter().filter(|c| c.activo).count();

    Ok(Json(json!({
        "success": true,
        "data": {
            "total": clientes.len(),
            "activos": activos,
            "clientes": clientes,
        },
    })))
}

pub async fn compute_reporte_financiero_json(filters: &ReporteFilters) -> laravel::Result<Value> {
    let (start, end) = resolve_date_bounds(filters);
    let movimientos: Vec<MovimientoFinanciero> = MovimientoFinanciero::query()
        .filter(MovimientoFinanciero::anulado.eq(false))
        .get()
        .await?
        .into_iter()
        .filter(|m| in_bounds(m.fecha, start, end))
        .collect();
    let categorias = CategoriaFinanciero::all().await?;

    let mut ingresos = Decimal::from(0);
    let mut egresos = Decimal::from(0);
    for m in &movimientos {
        if let Some(cat) = categorias.iter().find(|c| c.id_movimiento == m.id_movimiento) {
            if cat.tipo == "ingreso" {
                ingresos += m.monto.clone();
            } else {
                egresos += m.monto.clone();
            }
        }
    }

    let utilidad = ingresos.clone() - egresos.clone();

    Ok(json!({
        "success": true,
        "data": {
            "ingresos": ingresos,
            "egresos": egresos,
            "utilidad_neta": utilidad,
            "cantidad_movimientos": movimientos.len(),
        },
    }))
}

pub async fn reporte_financiero(Query(filters): Query<ReporteFilters>) -> laravel::Result<Response> {
    let fmt = filters
        .formato
        .as_deref()
        .map(str::trim)
        .unwrap_or("json")
        .to_lowercase();
    let body = compute_reporte_financiero_json(&filters).await?;

    if fmt == "pdf" {
        let data = &body["data"];
        let lines = vec![
            format!("Ingresos totales: Bs {}", data["ingresos"]),
            format!("Egresos totales: Bs {}", data["egresos"]),
            format!("Utilidad neta: Bs {}", data["utilidad_neta"]),
            format!("Cantidad de movimientos: {}", data["cantidad_movimientos"]),
        ];
        return Ok(pdf_response("reporte-financiero.pdf", "Reporte Financiero", &lines));
    }
    if matches!(fmt.as_str(), "csv" | "excel") {
        let data = &body["data"];
        let rows = vec![vec![
            data["ingresos"].to_string(),
            data["egresos"].to_string(),
            data["utilidad_neta"].to_string(),
            data["cantidad_movimientos"].to_string(),
        ]];
        return Ok(csv_response(
            "reporte-financiero.csv",
            &["Ingresos", "Egresos", "UtilidadNeta", "Movimientos"],
            &rows,
        ));
    }

    Ok(Response::new(Json(body)))
}

pub async fn libro_caja(Query(filters): Query<ReporteFilters>) -> laravel::Result<Json<Value>> {
    let (start, end) = resolve_date_bounds(&filters);
    let cajas: Vec<Caja> = Caja::query()
        .order_by(Caja::id_caja.desc())
        .get()
        .await?
        .into_iter()
        .filter(|c| in_bounds(c.fecha_apertura, start, end))
        .collect();
    let movimientos: Vec<MovimientoCaja> = MovimientoCaja::query()
        .order_by(MovimientoCaja::id_movimiento_caja.desc())
        .get()
        .await?
        .into_iter()
        .filter(|m| in_bounds(m.fecha, start, end))
        .collect();

    Ok(Json(json!({
        "success": true,
        "data": {
            "cajas": cajas,
            "movimientos": movimientos,
        },
    })))
}

pub async fn reporte_usuarios() -> laravel::Result<Json<Value>> {
    let usuarios = Usuario::all().await?;
    let activos = usuarios.iter().filter(|u| u.estado == "activo").count();

    Ok(Json(json!({
        "success": true,
        "data": {
            "total": usuarios.len(),
            "activos": activos,
        },
    })))
}

pub async fn rentabilidad() -> laravel::Result<Json<Value>> {
    let detalles = DetalleVenta::query()
        .filter(DetalleVenta::anulado.eq(false))
        .get()
        .await?;
    let productos = Producto::all().await?;

    let mut ingresos = Decimal::from(0);
    let mut costo_estimado = Decimal::from(0);

    for d in detalles {
        ingresos += d.subtotal;
        if let Some(p) = productos.iter().find(|p| p.id_producto == d.id_producto)
            && let Some(ref pc) = p.precio_compra
        {
            costo_estimado += pc.clone() * Decimal::from(d.cantidad);
        }
    }

    let margen = ingresos.clone() - costo_estimado.clone();

    Ok(Json(json!({
        "success": true,
        "data": {
            "ingresos": ingresos,
            "costo_estimado": costo_estimado,
            "margen_bruto": margen,
        },
    })))
}

pub async fn reporte_auditoria() -> laravel::Result<Json<Value>> {
    let items = Auditoria::query()
        .order_by(Auditoria::id_auditoria.desc())
        .limit(100)
        .get()
        .await?;

    Ok(Json(json!({
        "success": true,
        "data": items,
    })))
}
