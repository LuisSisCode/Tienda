use laravel::numeric::Decimal;
use laravel::prelude::*;
use serde_json::{Value, json};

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

pub async fn tendencias() -> laravel::Result<Json<Value>> {
    let ventas = Venta::query()
        .filter(Venta::estado.eq("completada"))
        .order_by(Venta::fecha_hora.desc())
        .limit(100)
        .get()
        .await?;

    let series: Vec<Value> = ventas
        .into_iter()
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

pub async fn reporte_ventas() -> laravel::Result<Json<Value>> {
    let ventas = Venta::query().order_by(Venta::id_venta.desc()).get().await?;
    let completadas: Vec<&Venta> = ventas.iter().filter(|v| v.estado == "completada").collect();
    let anuladas = ventas.iter().filter(|v| v.estado == "anulada").count();

    let mut total = Decimal::from(0);
    for v in &completadas {
        total += v.total.clone();
    }

    Ok(Json(json!({
        "success": true,
        "data": {
            "total_ventas": total,
            "cantidad_completadas": completadas.len(),
            "cantidad_anuladas": anuladas,
            "ventas": ventas,
        },
    })))
}

pub async fn desempeno_ventas() -> laravel::Result<Json<Value>> {
    let usuarios = Usuario::all().await?;
    let ventas = Venta::query().filter(Venta::estado.eq("completada")).get().await?;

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

pub async fn reporte_financiero() -> laravel::Result<Json<Value>> {
    let movimientos = MovimientoFinanciero::all().await?;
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

    Ok(Json(json!({
        "success": true,
        "data": {
            "ingresos": ingresos,
            "egresos": egresos,
            "utilidad_neta": utilidad,
            "cantidad_movimientos": movimientos.len(),
        },
    })))
}

pub async fn libro_caja() -> laravel::Result<Json<Value>> {
    let cajas = Caja::query().order_by(Caja::id_caja.desc()).get().await?;
    let movimientos = MovimientoCaja::query()
        .order_by(MovimientoCaja::id_movimiento_caja.desc())
        .get()
        .await?;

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
