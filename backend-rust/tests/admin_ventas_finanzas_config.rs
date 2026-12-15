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

    Ok(())
}
