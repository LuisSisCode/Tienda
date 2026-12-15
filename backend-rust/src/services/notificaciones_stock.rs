use laravel::model::{create, update};

use crate::models::{Notificacion, Producto};

/// Evalúa el stock de una lista de productos y sincroniza sus alertas en `notificaciones`.
/// - `stock_actual <= 0` -> crea alerta `stock_out` (si no existe ya una no leída) y cierra `stock_low`.
/// - `0 < stock_actual <= stock_minimo` -> crea alerta `stock_low` (si no existe ya una no leída) y cierra `stock_out`.
/// - `stock_actual > stock_minimo` o producto inactivo -> marca como leídas las alertas previas del producto.
pub async fn evaluar_stock_productos(product_ids: &[i64]) -> laravel::Result<()> {
    if product_ids.is_empty() {
        return Ok(());
    }

    let productos = Producto::query()
        .filter(Producto::id_producto.is_in(product_ids.to_vec()))
        .get()
        .await?;

    let pendientes = Notificacion::query()
        .filter(Notificacion::leida.eq(false))
        .get()
        .await?;

    for prod in productos {
        let tag = format!("[#{}]", prod.id_producto);
        let alertas_prod: Vec<Notificacion> = pendientes
            .iter()
            .filter(|n| {
                matches!(n.tipo.as_str(), "stock_out" | "stock_low")
                    && (n.titulo.contains(&tag) || n.mensaje.contains(&tag))
            })
            .cloned()
            .collect();

        if !prod.activo || prod.stock_actual > prod.stock_minimo {
            for mut n in alertas_prod {
                update!(n { leida: true }).await?;
            }
            continue;
        }

        if prod.stock_actual <= 0 {
            let mut ya_existe_out = false;
            for mut n in alertas_prod {
                if n.tipo == "stock_out" {
                    ya_existe_out = true;
                } else {
                    update!(n { leida: true }).await?;
                }
            }
            if !ya_existe_out {
                create!(Notificacion {
                    id_usuario: None,
                    tipo: "stock_out",
                    titulo: format!("Producto Agotado — {} {}", prod.nombre_p, tag),
                    mensaje: format!(
                        "El producto \"{}\" {} se ha agotado (stock actual: {}).",
                        prod.nombre_p, tag, prod.stock_actual
                    ),
                    leida: false,
                })
                .await?;
            }
        } else {
            let mut ya_existe_low = false;
            for mut n in alertas_prod {
                if n.tipo == "stock_low" {
                    ya_existe_low = true;
                } else {
                    update!(n { leida: true }).await?;
                }
            }
            if !ya_existe_low {
                create!(Notificacion {
                    id_usuario: None,
                    tipo: "stock_low",
                    titulo: format!("Stock Bajo — {} {}", prod.nombre_p, tag),
                    mensaje: format!(
                        "El producto \"{}\" {} tiene stock bajo ({} unidades; mínimo: {}).",
                        prod.nombre_p, tag, prod.stock_actual, prod.stock_minimo
                    ),
                    leida: false,
                })
                .await?;
            }
        }
    }

    Ok(())
}
