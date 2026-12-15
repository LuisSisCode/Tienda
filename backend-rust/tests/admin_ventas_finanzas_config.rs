use app::models::{CategoriaFinanciero, MetodoPago, Modulo, PermisoRolModulo, Rol, Usuario, UsuarioRol};
use app::seeders::seed_rbac_defaults;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn setup_admin_and_seed(app: &Application, email: &str) -> laravel::Result<(String, i64)> {
    let admin_rol = seed_rbac_defaults().await?;

    if MetodoPago::first_where(MetodoPago::nombre.eq("Efectivo"))
        .await?
        .is_none()
    {
        create!(MetodoPago {
            nombre: "Efectivo",
            activo: true,
        })
        .await?;
    }
    let metodo = MetodoPago::first_where(MetodoPago::nombre.eq("Efectivo"))
        .await?
        .unwrap();

    if CategoriaFinanciero::first_where(CategoriaFinanciero::nombre.eq("Venta de productos"))
        .await?
        .is_none()
    {
        create!(CategoriaFinanciero {
            nombre: "Venta de productos",
            tipo: "ingreso",
            clasificacion: Some("operativo".to_string()),
        })
        .await?;
    }

    let admin = create!(Usuario {
        nombre: "Admin",
        apellidos: "Ventas",
        correo: email,
        contrasena: "SalesPassword123!",
        estado: "activo",
        password_changed: true,
    })
    .await?;

    create!(UsuarioRol {
        id_usuario: admin.id_usuario,
        id_rol: admin_rol.id_rol,
    })
    .await?;

    let login = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": email,
            "contrasena": "SalesPassword123!",
        }))
        .await
        .json();

    Ok((login["token"].as_str().unwrap().to_string(), metodo.id_metodo_p))
}

#[laravel::test]
async fn caja_venta_revert_finanzas_and_config_work_end_to_end(app: Application) -> laravel::Result<()> {
    let (token, id_metodo) = setup_admin_and_seed(&app, "sales-admin@tienda.local").await?;

    // Seed inventario -> categoria -> producto
    let inv = app
        .post("/api/admin/inventarios")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "nombre": "Tienda Principal" }))
        .await
        .json();
    let id_inv = inv["data"]["id_inventario"].as_i64().unwrap();

    let cat = app
        .post("/api/admin/categorias-inventario")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "id_inventario": id_inv, "nombre": "Fajas" }))
        .await
        .json();
    let id_cat = cat["data"]["id_categoria"].as_i64().unwrap();

    let prod = app
        .post("/api/admin/productos")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "id_categoria": id_cat,
            "nombre_p": "Faja Térmica",
            "unidad_medida": "unidad",
            "precio_venta_base": "150.00",
            "stock_actual": 10,
        }))
        .await
        .json();
    let id_prod = prod["data"]["id_producto"].as_i64().unwrap();

    // Cannot sell without open caja
    app.post("/api/admin/ventas")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "id_metodo_pago": id_metodo,
            "items": [{ "id_producto": id_prod, "cantidad": 2 }]
        }))
        .await
        .assert_unprocessable();

    // Open caja
    let caja_res = app
        .post("/api/admin/cajas/abrir")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "monto_apertura": "100.00" }))
        .await;
    caja_res.assert_created();
    let id_caja = caja_res.json()["data"]["id_caja"].as_i64().unwrap();

    // Create venta using PHP-compatible fields (detalles, cliente_nombre, monto_recibido)
    let venta_res = app
        .post("/api/admin/ventas")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "id_metodo_pago": id_metodo,
            "cliente_nombre": "Cliente Final",
            "descuento": "20.00",
            "monto_recibido": "300.00",
            "detalles": [{ "id_producto": id_prod, "cantidad": 2 }]
        }))
        .await;
    venta_res.assert_created();
    let venta_body = venta_res.json();
    let id_venta = venta_body["data"]["id"].as_i64().unwrap();
    assert_eq!(venta_body["data"]["total"], "280.00");
    assert_eq!(venta_body["data"]["cambio"], "20.00");
    assert_eq!(venta_body["data"]["detalles"].as_array().unwrap().len(), 1);

    let boleta = app
        .get(format!("/api/admin/ventas/{id_venta}/boleta"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    boleta.assert_ok();
    assert_eq!(boleta.json()["tipo"], "venta");
    assert_eq!(boleta.json()["cambio"], "20.00");

    // Check stock decremented (10 -> 8)
    let prod_after = app
        .get(format!("/api/admin/productos/{id_prod}"))
        .header("authorization", format!("Bearer {token}"))
        .await
        .json();
    assert_eq!(prod_after["data"]["stock_actual"], 8);

    // Check caja resumen (100 + 280 = 380)
    let resumen = app
        .get(format!("/api/admin/cajas/{id_caja}/resumen"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    resumen.assert_ok();
    assert_eq!(resumen.json()["data"]["monto_esperado"], "380.00");

    // Close caja
    app.post("/api/admin/cajas/cerrar")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "observaciones": "Cuadre correcto" }))
        .await
        .assert_ok();

    // Revert venta -> stock restored (8 -> 10)
    app.post(format!("/api/admin/ventas/{id_venta}/revert"))
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "motivo_anulacion": "Devolución total" }))
        .await
        .assert_ok();

    let prod_reverted = app
        .get(format!("/api/admin/productos/{id_prod}"))
        .header("authorization", format!("Bearer {token}"))
        .await
        .json();
    assert_eq!(prod_reverted["data"]["stock_actual"], 10);

    // Finanzas balance & Configuracion & Auditoria (ingresos = 0 after venta revert)
    let bal = app
        .get("/api/admin/finanzas/balance")
        .header("authorization", format!("Bearer {token}"))
        .await;
    bal.assert_ok();
    assert_eq!(bal.json()["data"]["ingresos"], "0");

    app.put("/api/admin/configuraciones/nombre_tienda")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "valor": "Tienda Gianna", "descripcion": "Nombre comercial" }))
        .await
        .assert_created();

    let aud = app
        .get("/api/admin/auditorias")
        .header("authorization", format!("Bearer {token}"))
        .await;
    aud.assert_ok();
    assert!(!aud.json()["data"].as_array().unwrap().is_empty());

    // Regression 1: Duplicate product in detalles is rejected (422)
    app.post("/api/admin/cajas/abrir")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "monto_apertura": "50.00" }))
        .await
        .assert_created();

    app.post("/api/admin/ventas")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "id_metodo_pago": id_metodo,
            "detalles": [
                { "id_producto": id_prod, "cantidad": 6 },
                { "id_producto": id_prod, "cantidad": 6 }
            ]
        }))
        .await
        .assert_unprocessable();

    // Regression 2: Non-admin cashier cannot view another user's venta/boleta (IDOR 403)
    let cajero_rol = create!(Rol {
        nombre: "CajeroVentas",
        descripcion: Some("Solo sus ventas".to_string()),
    })
    .await?;
    let ventas_mod = Modulo::first_where(Modulo::nombre.eq("Ventas")).await?.unwrap();
    create!(PermisoRolModulo {
        id_rol: cajero_rol.id_rol,
        id_modulo: ventas_mod.id_modulo,
        puede_ver: true,
    })
    .await?;

    let cajero = create!(Usuario {
        nombre: "Otro",
        apellidos: "Cajero",
        correo: "otro-cajero@tienda.local",
        contrasena: "CajeroPassword123!",
        estado: "activo",
        password_changed: true,
    })
    .await?;
    create!(UsuarioRol {
        id_usuario: cajero.id_usuario,
        id_rol: cajero_rol.id_rol,
    })
    .await?;

    let cajero_login = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "otro-cajero@tienda.local",
            "contrasena": "CajeroPassword123!",
        }))
        .await
        .json();
    let cajero_token = cajero_login["token"].as_str().unwrap().to_string();

    app.get(format!("/api/admin/ventas/{id_venta}"))
        .header("authorization", format!("Bearer {cajero_token}"))
        .await
        .assert_forbidden();

    app.get(format!("/api/admin/ventas/{id_venta}/boleta"))
        .header("authorization", format!("Bearer {cajero_token}"))
        .await
        .assert_forbidden();

    // Clientes CRUD + duplicate cedula_i (422)
    let cli = app
        .post("/api/admin/clientes")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "nombre": "María López",
            "telefono": "70012345",
            "cedula_i": "1234567",
            "direccion": "Av. Principal #10",
        }))
        .await;
    cli.assert_created();
    let id_cli = cli.json()["data"]["id"].as_i64().unwrap();

    app.post("/api/admin/clientes")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "nombre": "Duplicado", "cedula_i": "1234567" }))
        .await
        .assert_unprocessable();

    app.patch(format!("/api/admin/clientes/{id_cli}/activar"))
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    // Caja movimientos (ingreso +25.00)
    app.post("/api/admin/cajas/movimientos")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "tipo": "ingreso",
            "monto": "25.00",
            "descripcion": "Sencillo adicional",
        }))
        .await
        .assert_created();

    // Mixed pagos venta (3 units * 150 = 450: 200 Efectivo + 250 QR) + partial devolucion (1 unit)
    let qr = match MetodoPago::first_where(MetodoPago::nombre.eq("QR")).await? {
        Some(m) => m,
        None => {
            create!(MetodoPago {
                nombre: "QR",
                activo: true,
            })
            .await?
        }
    };

    let venta_mix = app
        .post("/api/admin/ventas")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "cliente_nombre": "María López",
            "pagos": [
                { "id_metodo_pago": id_metodo, "monto": "200.00" },
                { "id_metodo_pago": qr.id_metodo_p, "monto": "250.00" }
            ],
            "detalles": [{ "id_producto": id_prod, "cantidad": 3 }]
        }))
        .await;
    venta_mix.assert_created();
    let mix_json = venta_mix.json();
    let id_venta_mix = mix_json["data"]["id"].as_i64().unwrap();
    let id_det_mix = mix_json["data"]["detalles"][0]["id"].as_i64().unwrap();
    assert_eq!(mix_json["data"]["pagos"].as_array().unwrap().len(), 2);
    assert!(
        mix_json["data"]["metodo_pago"]["nombre"]
            .as_str()
            .unwrap()
            .starts_with("Mixto")
    );

    // Partial devolucion of 1 unit (150.00) -> stock 7 -> 8
    let dev_res = app
        .post(format!("/api/admin/ventas/{id_venta_mix}/devolucion"))
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "motivo": "Cambio de talla",
            "detalles": [{ "id_detalle_v": id_det_mix, "cantidad": 1 }]
        }))
        .await;
    dev_res.assert_created();
    assert_eq!(dev_res.json()["data"]["monto_reembolso"], "150.00");

    // Cannot over-return (> 2 remaining)
    app.post(format!("/api/admin/ventas/{id_venta_mix}/devolucion"))
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "motivo": "Intento exceso",
            "detalles": [{ "id_detalle_v": id_det_mix, "cantidad": 3 }]
        }))
        .await
        .assert_unprocessable();

    let venta_after_dev = app
        .get(format!("/api/admin/ventas/{id_venta_mix}"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    assert_eq!(venta_after_dev.json()["data"]["total_devuelto"], "150.00");
    assert_eq!(venta_after_dev.json()["data"]["total_neto"], "300.00");

    // Notificaciones
    let notif = app
        .post("/api/admin/notificaciones")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "tipo": "alerta",
            "titulo": "Stock bajo",
            "mensaje": "Revisar fajas",
        }))
        .await;
    notif.assert_created();
    let id_notif = notif.json()["data"]["id_notificacion"].as_i64().unwrap();

    app.put(format!("/api/admin/notificaciones/{id_notif}/leida"))
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    let notifs_list = app
        .get("/api/admin/notificaciones")
        .header("authorization", format!("Bearer {token}"))
        .await;
    notifs_list.assert_ok();
    assert_eq!(notifs_list.json()["no_leidas"], 0);

    // Reportes & auditorias-seguridad
    app.get("/api/admin/reportes/dashboard")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    app.get("/api/admin/reportes/v2/ventas")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    app.get("/api/admin/reportes/rentabilidad")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    app.get("/api/admin/auditorias-seguridad")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    // Caja PDF endpoint (application/pdf binary)
    let pdf_res = app
        .get(format!("/api/admin/cajas/{id_caja}/pdf"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    pdf_res.assert_ok();
    assert_eq!(pdf_res.header("content-type"), Some("application/pdf"));
    assert!(pdf_res.text().starts_with("%PDF-1.4"));

    // Compras saldo-cajas-cerradas & Sanctum CSRF compat
    let saldo_res = app
        .get("/api/admin/compras/saldo-cajas-cerradas")
        .header("authorization", format!("Bearer {token}"))
        .await;
    saldo_res.assert_ok();
    assert!(saldo_res.json()["data"]["total_cajas_cerradas"].is_string());

    let csrf_res = app.get("/sanctum/csrf-cookie").await;
    csrf_res.assert_status(204);

    // Backup export + download + path-traversal rejection
    let exp_res = app
        .get("/api/admin/respaldo/exportar")
        .header("authorization", format!("Bearer {token}"))
        .await;
    exp_res.assert_ok();
    let filename = exp_res.json()["filename"].as_str().unwrap().to_string();

    app.get(format!("/api/admin/respaldo/descargar/{filename}"))
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    app.get("/api/admin/respaldo/descargar/..%2F.env")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_status(400);

    // Hardware config + QZ PQC signature
    app.post("/api/admin/hardware/config")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "printer_name": "POS-80", "paper_width_mm": 80, "auto_print": true }))
        .await
        .assert_ok();

    let qz_res = app
        .post("/api/admin/hardware/qz-sign")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "to_sign": "qz-challenge-123" }))
        .await;
    qz_res.assert_ok();
    assert_eq!(qz_res.json()["algorithm"], "ML-DSA-65");

    // Forgot password flow
    app.post("/api/admin/auth/forgot-password")
        .json(json!({ "correo": "sales-admin@tienda.local" }))
        .await
        .assert_ok();

    // Internal endpoint without key returns 503
    app.get("/api/internal/reportes-data/general").await.assert_status(503);

    // Async task delegation (202 Accepted + idempotency + processing + PDF download)
    let idemp_key = format!("rep-ventas-{}", laravel::now());
    let task_res = app
        .post("/api/admin/tareas")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "tipo": "reporte_ventas_pdf",
            "version": 1,
            "idempotency_key": idemp_key,
            "payload": { "periodo": "mes" }
        }))
        .await;
    task_res.assert_status(202);
    let task_id = task_res.json()["task_id"].as_str().unwrap().to_string();

    // Idempotent replay returns the exact same task_id
    let replay_res = app
        .post("/api/admin/tareas")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "tipo": "reporte_ventas_pdf",
            "version": 1,
            "idempotency_key": idemp_key,
            "payload": { "periodo": "mes" }
        }))
        .await;
    replay_res.assert_status(202);
    assert_eq!(replay_res.json()["task_id"], task_id);
    assert_eq!(replay_res.json()["idempotent_replay"], true);

    // Ensure processed synchronously/deterministically and downloadable as PDF
    let proc_res = app
        .post(format!("/api/admin/tareas/{task_id}/procesar"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    proc_res.assert_ok();
    assert_eq!(proc_res.json()["data"]["estado"], "completado");

    let dl_res = app
        .get(format!("/api/admin/tareas/{task_id}/descargar"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    dl_res.assert_ok();
    assert_eq!(dl_res.header("content-type"), Some("application/pdf"));
    assert!(dl_res.text().starts_with("%PDF-1.4"));

    Ok(())
}
