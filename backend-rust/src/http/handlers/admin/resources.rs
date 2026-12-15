use std::collections::HashMap;

use laravel::numeric::Decimal;
use serde_json::{Value, json};

use crate::models::{
    Caja, CategoriaInventario, Cliente, DetalleDevolucion, DetalleVenta, Devolucion, Inventario, MetodoPago, Modulo,
    PermisoRolModulo, Producto, Rol, Usuario, UsuarioRol, Venta, VentaPago,
};

pub async fn usuario_resource(usuario: &Usuario) -> laravel::Result<Value> {
    let user_roles = UsuarioRol::query()
        .filter(UsuarioRol::id_usuario.eq(usuario.id_usuario))
        .get()
        .await?;

    let role_ids: Vec<i64> = user_roles.iter().map(|ur| ur.id_rol).collect();

    let (role_names, permisos_json) = if role_ids.is_empty() {
        (Vec::<String>::new(), Vec::<Value>::new())
    } else {
        let roles = Rol::query().filter(Rol::id_rol.is_in(role_ids.clone())).get().await?;
        let role_names: Vec<String> = roles.into_iter().map(|r| r.nombre).collect();

        let permisos = PermisoRolModulo::query()
            .filter(PermisoRolModulo::id_rol.is_in(role_ids))
            .get()
            .await?;
        let modulos = Modulo::all().await?;

        let permisos_json: Vec<Value> = permisos
            .into_iter()
            .map(|p| {
                let modulo_nombre = modulos
                    .iter()
                    .find(|m| m.id_modulo == p.id_modulo)
                    .map(|m| m.nombre.as_str());
                json!({
                    "modulo": modulo_nombre,
                    "puede_ver": p.puede_ver,
                    "puede_crear": p.puede_crear,
                    "puede_editar": p.puede_editar,
                    "puede_eliminar": p.puede_eliminar,
                    "puede_revertir": p.puede_revertir,
                })
            })
            .collect();

        (role_names, permisos_json)
    };

    Ok(json!({
        "id_usuario": usuario.id_usuario,
        "nombre": usuario.nombre,
        "apellidos": usuario.apellidos,
        "correo": usuario.correo,
        "cargo": usuario.cargo,
        "estado": usuario.estado,
        "password_changed": usuario.password_changed,
        "correo_verificado_en": usuario.correo_verificado_en.map(|t| t.to_string()),
        "mfa_enabled": usuario.mfa_enabled,
        "bloqueado_hasta": usuario.bloqueado_hasta.map(|t| t.to_string()),
        "ultimo_acceso": usuario.ultimo_acceso.map(|t| t.to_string()),
        "creado_en": usuario.creado_en.to_string(),
        "actualizado_en": usuario.actualizado_en.to_string(),
        "roles": role_names,
        "permisos": permisos_json,
    }))
}

pub async fn rol_resource(rol: &Rol) -> laravel::Result<Value> {
    let permisos = PermisoRolModulo::query()
        .filter(PermisoRolModulo::id_rol.eq(rol.id_rol))
        .get()
        .await?;
    let modulos = Modulo::all().await?;

    let permisos_json: Vec<Value> = permisos
        .into_iter()
        .map(|p| {
            let modulo = modulos.iter().find(|m| m.id_modulo == p.id_modulo).map(|m| {
                json!({
                    "id": m.id_modulo,
                    "nombre": m.nombre,
                })
            });
            json!({
                "id": p.id_permiso,
                "modulo": modulo,
                "puede_ver": p.puede_ver,
                "puede_crear": p.puede_crear,
                "puede_editar": p.puede_editar,
                "puede_eliminar": p.puede_eliminar,
                "puede_revertir": p.puede_revertir,
            })
        })
        .collect();

    Ok(json!({
        "id": rol.id_rol,
        "nombre": rol.nombre,
        "descripcion": rol.descripcion,
        "permisos": permisos_json,
    }))
}

pub fn cliente_resource(c: &Cliente) -> Value {
    json!({
        "id": c.id_cliente,
        "id_cliente": c.id_cliente,
        "nombre": c.nombre,
        "telefono": c.telefono,
        "cedula_i": c.cedula_i,
        "direccion": c.direccion,
        "activo": c.activo,
        "creado_en": c.creado_en.to_string(),
    })
}

pub async fn categoria_resource(cat: &CategoriaInventario) -> laravel::Result<Value> {
    let inv = Inventario::find(cat.id_inventario).await?;

    Ok(json!({
        "id": cat.id_categoria,
        "id_categoria": cat.id_categoria,
        "id_inventario": cat.id_inventario,
        "nombre": cat.nombre,
        "descripcion": cat.descripcion,
        "activo": cat.activo,
        "inventario": inv.map(|i| json!({
            "id": i.id_inventario,
            "id_inventario": i.id_inventario,
            "nombre": i.nombre,
        })),
        "creado_en": cat.creado_en.to_string(),
        "actualizado_en": cat.actualizado_en.to_string(),
    }))
}

pub async fn inventario_resource(inv: &Inventario, include_categorias: bool) -> laravel::Result<Value> {
    let mut obj = json!({
        "id": inv.id_inventario,
        "id_inventario": inv.id_inventario,
        "nombre": inv.nombre,
        "descripcion": inv.descripcion,
        "foto": inv.foto,
        "activo": inv.activo,
        "creado_en": inv.creado_en.to_string(),
    });

    if include_categorias {
        let categorias = CategoriaInventario::query()
            .filter(CategoriaInventario::id_inventario.eq(inv.id_inventario))
            .order_by(CategoriaInventario::id_categoria.asc())
            .get()
            .await?;

        let cats_json: Vec<Value> = categorias
            .into_iter()
            .map(|c| {
                json!({
                    "id": c.id_categoria,
                    "id_categoria": c.id_categoria,
                    "nombre": c.nombre,
                    "descripcion": c.descripcion,
                    "activo": c.activo,
                })
            })
            .collect();

        if let Some(map) = obj.as_object_mut() {
            map.insert("categorias".to_string(), Value::Array(cats_json));
        }
    }

    Ok(obj)
}

pub async fn producto_resource(prod: &Producto, puede_ver_costos: bool) -> laravel::Result<Value> {
    let cat = CategoriaInventario::find(prod.id_categoria).await?;
    let stock_bajo = prod.stock_actual <= prod.stock_minimo;

    let mut obj = json!({
        "id": prod.id_producto,
        "id_producto": prod.id_producto,
        "nombre": prod.nombre_p,
        "nombre_p": prod.nombre_p,
        "codigo_barra": prod.codigo_barra,
        "codigo_barras": prod.codigo_barra,
        "foto": prod.foto,
        "unidad_medida": prod.unidad_medida,
        "precio_venta_base": prod.precio_venta_base,
        "stock_actual": prod.stock_actual,
        "stock_total": prod.stock_actual,
        "stock_minimo": prod.stock_minimo,
        "stock_bajo": stock_bajo,
        "id_categoria": prod.id_categoria,
        "activo": prod.activo,
        "creado_en": prod.creado_en.to_string(),
        "actualizado_en": prod.actualizado_en.to_string(),
        "categoria": cat.map(|c| json!({
            "id": c.id_categoria,
            "id_categoria": c.id_categoria,
            "id_inventario": c.id_inventario,
            "nombre": c.nombre,
        })),
    });

    if puede_ver_costos && let Some(map) = obj.as_object_mut() {
        map.insert("precio_compra".to_string(), json!(prod.precio_compra));
    }

    Ok(obj)
}

pub async fn devolucion_resource(dev: &Devolucion) -> laravel::Result<Value> {
    let usuario = Usuario::find(dev.id_usuario).await?;
    let caja = match dev.id_caja {
        Some(id_c) => Caja::find(id_c).await?,
        None => None,
    };
    let detalles = DetalleDevolucion::query()
        .filter(DetalleDevolucion::id_devolucion.eq(dev.id_devolucion))
        .order_by(DetalleDevolucion::id_detalle_d.asc())
        .get()
        .await?;

    let mut det_json = Vec::with_capacity(detalles.len());
    for d in detalles {
        let prod = Producto::find(d.id_producto).await?;
        det_json.push(json!({
            "id": d.id_detalle_d,
            "id_detalle_v": d.id_detalle_v,
            "id_producto": d.id_producto,
            "cantidad": d.cantidad,
            "monto_devuelto": d.monto_devuelto,
            "producto": prod.map(|p| json!({
                "id": p.id_producto,
                "nombre": p.nombre_p,
                "codigo_barra": p.codigo_barra,
            })),
        }));
    }

    Ok(json!({
        "id": dev.id_devolucion,
        "id_devolucion": dev.id_devolucion,
        "id_venta": dev.id_venta,
        "id_usuario": dev.id_usuario,
        "id_caja": dev.id_caja,
        "monto_reembolso": dev.monto_reembolso,
        "motivo": dev.motivo,
        "fecha_devolucion": dev.fecha_devolucion.to_string(),
        "creado_en": dev.creado_en.to_string(),
        "usuario": usuario.map(|u| json!({
            "id": u.id_usuario,
            "nombre": format!("{} {}", u.nombre, u.apellidos),
        })),
        "caja": caja.map(|c| json!({
            "id": c.id_caja,
            "estado": c.estado,
        })),
        "detalles": det_json,
    }))
}

pub async fn venta_resource(venta: &Venta) -> laravel::Result<Value> {
    let usuario = Usuario::find(venta.id_usuario).await?;
    let metodo = MetodoPago::find(venta.id_metodo_pago).await?;
    let caja = Caja::find(venta.id_caja).await?;
    let detalles = DetalleVenta::query()
        .filter(DetalleVenta::id_venta.eq(venta.id_venta))
        .order_by(DetalleVenta::id_detalle_v.asc())
        .get()
        .await?;

    let venta_pagos = VentaPago::query()
        .filter(VentaPago::id_venta.eq(venta.id_venta))
        .order_by(VentaPago::id_pago.asc())
        .get()
        .await?;
    let mut pagos_json = Vec::with_capacity(venta_pagos.len());
    let mut metodo_nombres = Vec::with_capacity(venta_pagos.len());
    for vp in &venta_pagos {
        let mp = MetodoPago::find(vp.id_metodo_pago).await?;
        let nombre = mp.map(|m| m.nombre).unwrap_or_else(|| "Método".to_string());
        metodo_nombres.push(nombre.clone());
        pagos_json.push(json!({
            "id_metodo_pago": vp.id_metodo_pago,
            "metodo": nombre,
            "monto": vp.monto,
        }));
    }

    let mut total_devuelto = Decimal::from(0);
    let mut detalles_json = Vec::with_capacity(detalles.len());
    for det in detalles {
        let prod = Producto::find(det.id_producto).await?;
        let devs = DetalleDevolucion::query()
            .filter(DetalleDevolucion::id_detalle_v.eq(det.id_detalle_v))
            .get()
            .await?;
        let cant_devuelta: i32 = devs.iter().map(|d| d.cantidad).sum();
        let mut monto_dev = Decimal::from(0);
        for d in devs {
            monto_dev += d.monto_devuelto;
        }
        total_devuelto += monto_dev.clone();

        detalles_json.push(json!({
            "id": det.id_detalle_v,
            "id_producto": det.id_producto,
            "cantidad": det.cantidad,
            "cantidad_devuelta": cant_devuelta,
            "monto_devuelto": monto_dev,
            "precio_unitario": det.precio_unitario,
            "subtotal": det.subtotal,
            "anulado": det.anulado,
            "fecha_anulacion": det.fecha_anulacion.map(|t| t.to_string()),
            "motivo_anulacion": det.motivo_anulacion,
            "producto": prod.map(|p| json!({
                "id": p.id_producto,
                "nombre": p.nombre_p,
                "codigo_barra": p.codigo_barra,
                "unidad_medida": p.unidad_medida,
            })),
        }));
    }

    let mut total_neto = venta.total.clone() - total_devuelto.clone();
    if total_neto < Decimal::from(0) {
        total_neto = Decimal::from(0);
    }

    let metodo_pago_json = metodo.map(|m| {
        let nombre = if metodo_nombres.len() > 1 {
            format!("Mixto ({})", metodo_nombres.join(" + "))
        } else {
            m.nombre
        };
        json!({
            "id": m.id_metodo_p,
            "nombre": nombre,
        })
    });

    Ok(json!({
        "id": venta.id_venta,
        "id_venta": venta.id_venta,
        "numero_boleta": venta.numero_boleta,
        "cliente_nombre": venta.razon_social,
        "cliente": venta.razon_social,
        "razon_social": venta.razon_social,
        "tipo_venta": venta.tipo_venta,
        "fecha_hora": venta.fecha_hora.to_string(),
        "subtotal": venta.subtotal,
        "descuento": venta.descuento,
        "total": venta.total,
        "total_devuelto": total_devuelto,
        "total_neto": total_neto,
        "monto_recibido": venta.monto_recibido,
        "cambio": venta.cambio,
        "estado": venta.estado,
        "creado_en": venta.creado_en.to_string(),
        "usuario": usuario.map(|u| json!({
            "id": u.id_usuario,
            "nombre": format!("{} {}", u.nombre, u.apellidos),
        })),
        "metodo_pago": metodo_pago_json,
        "pagos": pagos_json,
        "caja": caja.map(|c| json!({
            "id": c.id_caja,
            "estado": c.estado,
        })),
        "detalles": detalles_json,
    }))
}

pub async fn usuarios_resource_batch(usuarios: &[Usuario]) -> laravel::Result<Vec<Value>> {
    if usuarios.is_empty() {
        return Ok(Vec::new());
    }
    let user_ids: Vec<i64> = usuarios.iter().map(|u| u.id_usuario).collect();
    let user_roles = UsuarioRol::query()
        .filter(UsuarioRol::id_usuario.is_in(user_ids))
        .get()
        .await?;
    let roles = Rol::all().await?;
    let permisos = PermisoRolModulo::all().await?;
    let modulos = Modulo::all().await?;

    let rol_map: HashMap<i64, &Rol> = roles.iter().map(|r| (r.id_rol, r)).collect();
    let mod_map: HashMap<i64, &str> = modulos.iter().map(|m| (m.id_modulo, m.nombre.as_str())).collect();

    let mut out = Vec::with_capacity(usuarios.len());
    for u in usuarios {
        let r_ids: Vec<i64> = user_roles
            .iter()
            .filter(|ur| ur.id_usuario == u.id_usuario)
            .map(|ur| ur.id_rol)
            .collect();
        let role_names: Vec<&str> = r_ids
            .iter()
            .filter_map(|rid| rol_map.get(rid).map(|r| r.nombre.as_str()))
            .collect();
        let permisos_json: Vec<Value> = permisos
            .iter()
            .filter(|p| r_ids.contains(&p.id_rol))
            .map(|p| {
                json!({
                    "modulo": mod_map.get(&p.id_modulo).copied(),
                    "puede_ver": p.puede_ver,
                    "puede_crear": p.puede_crear,
                    "puede_editar": p.puede_editar,
                    "puede_eliminar": p.puede_eliminar,
                    "puede_revertir": p.puede_revertir,
                })
            })
            .collect();
        out.push(json!({
            "id_usuario": u.id_usuario,
            "nombre": u.nombre,
            "apellidos": u.apellidos,
            "correo": u.correo,
            "cargo": u.cargo,
            "estado": u.estado,
            "password_changed": u.password_changed,
            "correo_verificado_en": u.correo_verificado_en.map(|t| t.to_string()),
            "mfa_enabled": u.mfa_enabled,
            "bloqueado_hasta": u.bloqueado_hasta.map(|t| t.to_string()),
            "ultimo_acceso": u.ultimo_acceso.map(|t| t.to_string()),
            "creado_en": u.creado_en.to_string(),
            "actualizado_en": u.actualizado_en.to_string(),
            "roles": role_names,
            "permisos": permisos_json,
        }));
    }
    Ok(out)
}

pub async fn roles_resource_batch(roles: &[Rol]) -> laravel::Result<Vec<Value>> {
    if roles.is_empty() {
        return Ok(Vec::new());
    }
    let role_ids: Vec<i64> = roles.iter().map(|r| r.id_rol).collect();
    let permisos = PermisoRolModulo::query()
        .filter(PermisoRolModulo::id_rol.is_in(role_ids))
        .get()
        .await?;
    let modulos = Modulo::all().await?;
    let mod_map: HashMap<i64, &Modulo> = modulos.iter().map(|m| (m.id_modulo, m)).collect();

    Ok(roles
        .iter()
        .map(|rol| {
            let permisos_json: Vec<Value> = permisos
                .iter()
                .filter(|p| p.id_rol == rol.id_rol)
                .map(|p| {
                    let modulo = mod_map.get(&p.id_modulo).map(|m| {
                        json!({
                            "id": m.id_modulo,
                            "nombre": m.nombre,
                        })
                    });
                    json!({
                        "id": p.id_permiso,
                        "modulo": modulo,
                        "puede_ver": p.puede_ver,
                        "puede_crear": p.puede_crear,
                        "puede_editar": p.puede_editar,
                        "puede_eliminar": p.puede_eliminar,
                        "puede_revertir": p.puede_revertir,
                    })
                })
                .collect();
            json!({
                "id": rol.id_rol,
                "nombre": rol.nombre,
                "descripcion": rol.descripcion,
                "permisos": permisos_json,
            })
        })
        .collect())
}

pub async fn categorias_resource_batch(cats: &[CategoriaInventario]) -> laravel::Result<Vec<Value>> {
    if cats.is_empty() {
        return Ok(Vec::new());
    }
    let inv_ids: Vec<i64> = cats.iter().map(|c| c.id_inventario).collect();
    let invs = Inventario::query()
        .filter(Inventario::id_inventario.is_in(inv_ids))
        .get()
        .await?;
    let inv_map: HashMap<i64, &Inventario> = invs.iter().map(|i| (i.id_inventario, i)).collect();

    Ok(cats
        .iter()
        .map(|cat| {
            json!({
                "id": cat.id_categoria,
                "id_categoria": cat.id_categoria,
                "id_inventario": cat.id_inventario,
                "nombre": cat.nombre,
                "descripcion": cat.descripcion,
                "activo": cat.activo,
                "inventario": inv_map.get(&cat.id_inventario).map(|i| json!({
                    "id": i.id_inventario,
                    "id_inventario": i.id_inventario,
                    "nombre": i.nombre,
                })),
                "creado_en": cat.creado_en.to_string(),
                "actualizado_en": cat.actualizado_en.to_string(),
            })
        })
        .collect())
}

pub async fn productos_resource_batch(productos: &[Producto], puede_ver_costos: bool) -> laravel::Result<Vec<Value>> {
    if productos.is_empty() {
        return Ok(Vec::new());
    }
    let cat_ids: Vec<i64> = productos.iter().map(|p| p.id_categoria).collect();
    let cats = CategoriaInventario::query()
        .filter(CategoriaInventario::id_categoria.is_in(cat_ids))
        .get()
        .await?;
    let cat_map: HashMap<i64, &CategoriaInventario> = cats.iter().map(|c| (c.id_categoria, c)).collect();

    Ok(productos
        .iter()
        .map(|prod| {
            let stock_bajo = prod.stock_actual <= prod.stock_minimo;
            let mut obj = json!({
                "id": prod.id_producto,
                "id_producto": prod.id_producto,
                "nombre": prod.nombre_p,
                "nombre_p": prod.nombre_p,
                "codigo_barra": prod.codigo_barra,
                "codigo_barras": prod.codigo_barra,
                "foto": prod.foto,
                "unidad_medida": prod.unidad_medida,
                "precio_venta_base": prod.precio_venta_base,
                "stock_actual": prod.stock_actual,
                "stock_total": prod.stock_actual,
                "stock_minimo": prod.stock_minimo,
                "stock_bajo": stock_bajo,
                "id_categoria": prod.id_categoria,
                "activo": prod.activo,
                "creado_en": prod.creado_en.to_string(),
                "actualizado_en": prod.actualizado_en.to_string(),
                "categoria": cat_map.get(&prod.id_categoria).map(|c| json!({
                    "id": c.id_categoria,
                    "id_categoria": c.id_categoria,
                    "id_inventario": c.id_inventario,
                    "nombre": c.nombre,
                })),
            });
            if puede_ver_costos && let Some(map) = obj.as_object_mut() {
                map.insert("precio_compra".to_string(), json!(prod.precio_compra));
            }
            obj
        })
        .collect())
}

pub async fn devoluciones_resource_batch(devs: &[Devolucion]) -> laravel::Result<Vec<Value>> {
    if devs.is_empty() {
        return Ok(Vec::new());
    }
    let dev_ids: Vec<i64> = devs.iter().map(|d| d.id_devolucion).collect();
    let user_ids: Vec<i64> = devs.iter().map(|d| d.id_usuario).collect();
    let caja_ids: Vec<i64> = devs.iter().filter_map(|d| d.id_caja).collect();

    let usuarios = Usuario::query()
        .filter(Usuario::id_usuario.is_in(user_ids))
        .get()
        .await?;
    let cajas = if caja_ids.is_empty() {
        Vec::new()
    } else {
        Caja::query().filter(Caja::id_caja.is_in(caja_ids)).get().await?
    };
    let detalles = DetalleDevolucion::query()
        .filter(DetalleDevolucion::id_devolucion.is_in(dev_ids))
        .order_by(DetalleDevolucion::id_detalle_d.asc())
        .get()
        .await?;
    let prod_ids: Vec<i64> = detalles.iter().map(|d| d.id_producto).collect();
    let prods = if prod_ids.is_empty() {
        Vec::new()
    } else {
        Producto::query()
            .filter(Producto::id_producto.is_in(prod_ids))
            .get()
            .await?
    };

    let user_map: HashMap<i64, &Usuario> = usuarios.iter().map(|u| (u.id_usuario, u)).collect();
    let caja_map: HashMap<i64, &Caja> = cajas.iter().map(|c| (c.id_caja, c)).collect();
    let prod_map: HashMap<i64, &Producto> = prods.iter().map(|p| (p.id_producto, p)).collect();

    Ok(devs
        .iter()
        .map(|dev| {
            let det_json: Vec<Value> = detalles
                .iter()
                .filter(|d| d.id_devolucion == dev.id_devolucion)
                .map(|d| {
                    json!({
                        "id": d.id_detalle_d,
                        "id_detalle_v": d.id_detalle_v,
                        "id_producto": d.id_producto,
                        "cantidad": d.cantidad,
                        "monto_devuelto": d.monto_devuelto,
                        "producto": prod_map.get(&d.id_producto).map(|p| json!({
                            "id": p.id_producto,
                            "nombre": p.nombre_p,
                            "codigo_barra": p.codigo_barra,
                        })),
                    })
                })
                .collect();

            json!({
                "id": dev.id_devolucion,
                "id_devolucion": dev.id_devolucion,
                "id_venta": dev.id_venta,
                "id_usuario": dev.id_usuario,
                "id_caja": dev.id_caja,
                "monto_reembolso": dev.monto_reembolso,
                "motivo": dev.motivo,
                "fecha_devolucion": dev.fecha_devolucion.to_string(),
                "creado_en": dev.creado_en.to_string(),
                "usuario": user_map.get(&dev.id_usuario).map(|u| json!({
                    "id": u.id_usuario,
                    "nombre": format!("{} {}", u.nombre, u.apellidos),
                })),
                "caja": dev.id_caja.and_then(|cid| caja_map.get(&cid)).map(|c| json!({
                    "id": c.id_caja,
                    "estado": c.estado,
                })),
                "detalles": det_json,
            })
        })
        .collect())
}

pub async fn ventas_resource_batch(ventas: &[Venta]) -> laravel::Result<Vec<Value>> {
    if ventas.is_empty() {
        return Ok(Vec::new());
    }
    let venta_ids: Vec<i64> = ventas.iter().map(|v| v.id_venta).collect();
    let user_ids: Vec<i64> = ventas.iter().map(|v| v.id_usuario).collect();
    let caja_ids: Vec<i64> = ventas.iter().map(|v| v.id_caja).collect();

    let usuarios = Usuario::query()
        .filter(Usuario::id_usuario.is_in(user_ids))
        .get()
        .await?;
    let cajas = Caja::query().filter(Caja::id_caja.is_in(caja_ids)).get().await?;
    let metodos = MetodoPago::all().await?;
    let detalles = DetalleVenta::query()
        .filter(DetalleVenta::id_venta.is_in(venta_ids.clone()))
        .order_by(DetalleVenta::id_detalle_v.asc())
        .get()
        .await?;
    let pagos = VentaPago::query()
        .filter(VentaPago::id_venta.is_in(venta_ids))
        .order_by(VentaPago::id_pago.asc())
        .get()
        .await?;

    let prod_ids: Vec<i64> = detalles.iter().map(|d| d.id_producto).collect();
    let prods = if prod_ids.is_empty() {
        Vec::new()
    } else {
        Producto::query()
            .filter(Producto::id_producto.is_in(prod_ids))
            .get()
            .await?
    };
    let det_ids: Vec<i64> = detalles.iter().map(|d| d.id_detalle_v).collect();
    let det_devs = if det_ids.is_empty() {
        Vec::new()
    } else {
        DetalleDevolucion::query()
            .filter(DetalleDevolucion::id_detalle_v.is_in(det_ids))
            .get()
            .await?
    };

    let user_map: HashMap<i64, &Usuario> = usuarios.iter().map(|u| (u.id_usuario, u)).collect();
    let caja_map: HashMap<i64, &Caja> = cajas.iter().map(|c| (c.id_caja, c)).collect();
    let metodo_map: HashMap<i64, &MetodoPago> = metodos.iter().map(|m| (m.id_metodo_p, m)).collect();
    let prod_map: HashMap<i64, &Producto> = prods.iter().map(|p| (p.id_producto, p)).collect();

    let mut out = Vec::with_capacity(ventas.len());
    for venta in ventas {
        let mut pagos_json = Vec::new();
        let mut metodo_nombres = Vec::new();
        for vp in pagos.iter().filter(|p| p.id_venta == venta.id_venta) {
            let nombre = metodo_map
                .get(&vp.id_metodo_pago)
                .map(|m| m.nombre.clone())
                .unwrap_or_else(|| "Método".to_string());
            metodo_nombres.push(nombre.clone());
            pagos_json.push(json!({
                "id_metodo_pago": vp.id_metodo_pago,
                "metodo": nombre,
                "monto": vp.monto,
            }));
        }

        let mut total_devuelto = Decimal::from(0);
        let mut detalles_json = Vec::new();
        for det in detalles.iter().filter(|d| d.id_venta == venta.id_venta) {
            let mut cant_devuelta = 0i32;
            let mut monto_dev = Decimal::from(0);
            for d in det_devs.iter().filter(|dd| dd.id_detalle_v == det.id_detalle_v) {
                cant_devuelta += d.cantidad;
                monto_dev += d.monto_devuelto.clone();
            }
            total_devuelto += monto_dev.clone();

            detalles_json.push(json!({
                "id": det.id_detalle_v,
                "id_producto": det.id_producto,
                "cantidad": det.cantidad,
                "cantidad_devuelta": cant_devuelta,
                "monto_devuelto": monto_dev,
                "precio_unitario": det.precio_unitario,
                "subtotal": det.subtotal,
                "anulado": det.anulado,
                "fecha_anulacion": det.fecha_anulacion.map(|t| t.to_string()),
                "motivo_anulacion": det.motivo_anulacion,
                "producto": prod_map.get(&det.id_producto).map(|p| json!({
                    "id": p.id_producto,
                    "nombre": p.nombre_p,
                    "codigo_barra": p.codigo_barra,
                    "unidad_medida": p.unidad_medida,
                })),
            }));
        }

        let mut total_neto = venta.total.clone() - total_devuelto.clone();
        if total_neto < Decimal::from(0) {
            total_neto = Decimal::from(0);
        }

        let metodo_pago_json = metodo_map.get(&venta.id_metodo_pago).map(|m| {
            let nombre = if metodo_nombres.len() > 1 {
                format!("Mixto ({})", metodo_nombres.join(" + "))
            } else {
                m.nombre.clone()
            };
            json!({
                "id": m.id_metodo_p,
                "nombre": nombre,
            })
        });

        out.push(json!({
            "id": venta.id_venta,
            "id_venta": venta.id_venta,
            "numero_boleta": venta.numero_boleta,
            "cliente_nombre": venta.razon_social,
            "cliente": venta.razon_social,
            "razon_social": venta.razon_social,
            "tipo_venta": venta.tipo_venta,
            "fecha_hora": venta.fecha_hora.to_string(),
            "subtotal": venta.subtotal,
            "descuento": venta.descuento,
            "total": venta.total,
            "total_devuelto": total_devuelto,
            "total_neto": total_neto,
            "monto_recibido": venta.monto_recibido,
            "cambio": venta.cambio,
            "estado": venta.estado,
            "creado_en": venta.creado_en.to_string(),
            "usuario": user_map.get(&venta.id_usuario).map(|u| json!({
                "id": u.id_usuario,
                "nombre": format!("{} {}", u.nombre, u.apellidos),
            })),
            "metodo_pago": metodo_pago_json,
            "pagos": pagos_json,
            "caja": caja_map.get(&venta.id_caja).map(|c| json!({
                "id": c.id_caja,
                "estado": c.estado,
            })),
            "detalles": detalles_json,
        }));
    }
    Ok(out)
}
