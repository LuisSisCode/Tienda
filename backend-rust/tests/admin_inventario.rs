use app::models::{Modulo, PermisoRolModulo, Rol, Usuario, UsuarioRol};
use app::seeders::seed_rbac_defaults;
use laravel::model::create;
use laravel::testing::prelude::*;

async fn create_admin_with_token(app: &Application, email: &str) -> laravel::Result<String> {
    let admin_rol = seed_rbac_defaults().await?;
    let admin = create!(Usuario {
        nombre: "Admin",
        apellidos: "Inventario",
        correo: email,
        contrasena: "InventoryPassword123!",
        estado: "activo",
        password_changed: true,
    })
    .await?;

    create!(UsuarioRol {
        id_usuario: admin.id_usuario,
        id_rol: admin_rol.id_rol,
    })
    .await?;

    let login: serde_json::Value = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": email,
            "contrasena": "InventoryPassword123!",
        }))
        .await
        .json();

    Ok(login["token"].as_str().unwrap().to_string())
}

#[laravel::test]
async fn rbac_blocks_inventario_without_permission(app: Application) -> laravel::Result<()> {
    let _ = seed_rbac_defaults().await?;
    let ventas_rol = create!(Rol {
        nombre: "Cajero",
        descripcion: Some("Solo ventas".to_string()),
    })
    .await?;
    let ventas_mod = Modulo::first_where(Modulo::nombre.eq("Ventas"))
        .await?
        .expect("Ventas module");
    create!(PermisoRolModulo {
        id_rol: ventas_rol.id_rol,
        id_modulo: ventas_mod.id_modulo,
        puede_ver: true,
    })
    .await?;

    let cajero = create!(Usuario {
        nombre: "Ana",
        apellidos: "Cajera",
        correo: "cajero-inv@tienda.local",
        contrasena: "CajeroPassword123!",
        estado: "activo",
        password_changed: true,
    })
    .await?;
    create!(UsuarioRol {
        id_usuario: cajero.id_usuario,
        id_rol: ventas_rol.id_rol,
    })
    .await?;

    let login: serde_json::Value = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "cajero-inv@tienda.local",
            "contrasena": "CajeroPassword123!",
        }))
        .await
        .json();
    let token = login["token"].as_str().unwrap().to_string();

    app.get("/api/admin/productos")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_forbidden();

    app.get("/api/admin/compras")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn inventario_productos_and_compras_update_stock_end_to_end(app: Application) -> laravel::Result<()> {
    let token = create_admin_with_token(&app, "inv-admin@tienda.local").await?;

    let inv_res = app
        .post("/api/admin/inventarios")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "nombre": "Bodega Central",
            "descripcion": "Almacén principal",
        }))
        .await;
    inv_res.assert_created();
    let id_inv = inv_res.json()["data"]["id_inventario"].as_i64().unwrap();

    let cat_res = app
        .post("/api/admin/categorias-inventario")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "id_inventario": id_inv,
            "nombre": "Fajas Colombianas",
        }))
        .await;
    cat_res.assert_created();
    let id_cat = cat_res.json()["data"]["id_categoria"].as_i64().unwrap();

    // Cannot delete inventario while it has categories
    app.delete(format!("/api/admin/inventarios/{id_inv}"))
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_unprocessable();

    let prod_res = app
        .post("/api/admin/productos")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "id_categoria": id_cat,
            "nombre_p": "Faja Moldeadora Clásica",
            "codigo_barra": "FAJA-001",
            "precio_venta_base": "250.00",
            "stock_actual": 5,
            "stock_minimo": 2,
        }))
        .await;
    prod_res.assert_created();
    let id_prod = prod_res.json()["data"]["id_producto"].as_i64().unwrap();

    // Lookup by barcode
    let code_res = app
        .get("/api/admin/productos/buscar-por-codigo/FAJA-001")
        .header("authorization", format!("Bearer {token}"))
        .await;
    code_res.assert_ok();
    assert_eq!(code_res.json()["data"]["id_producto"], id_prod);

    // Register purchase -> adds 10 to stock (5 -> 15)
    let compra_res = app
        .post("/api/admin/compras")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "fuente_fondos": "externo",
            "items": [
                {
                    "id_producto": id_prod,
                    "cantidad": 10,
                    "precio_unitario": "120.00",
                }
            ]
        }))
        .await;
    compra_res.assert_created();
    let id_compra = compra_res.json()["data"]["compra"]["id_compra"].as_i64().unwrap();

    let prod_after = app
        .get(format!("/api/admin/productos/{id_prod}"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    prod_after.assert_ok();
    assert_eq!(prod_after.json()["data"]["stock_actual"], 15);

    // Cannot delete product with purchases
    app.delete(format!("/api/admin/productos/{id_prod}"))
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_unprocessable();

    // Annul purchase -> reverts stock (15 -> 5)
    let annul_res = app
        .delete(format!("/api/admin/compras/{id_compra}"))
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "motivo_anulacion": "Error de factura" }))
        .await;
    annul_res.assert_ok();
    assert_eq!(annul_res.json()["data"]["estado"], "anulada");

    let prod_reverted = app
        .get(format!("/api/admin/productos/{id_prod}"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    assert_eq!(prod_reverted.json()["data"]["stock_actual"], 5);

    // Regression: negative precio_compra is rejected (422)
    app.post("/api/admin/productos")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "id_categoria": id_cat,
            "nombre_p": "Producto Inválido",
            "precio_compra": "-10.00",
            "precio_venta_base": "100.00",
        }))
        .await
        .assert_unprocessable();

    // Regression: duplicate id_producto in compra is rejected (422)
    app.post("/api/admin/compras")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({
            "fuente_fondos": "externo",
            "items": [
                { "id_producto": id_prod, "cantidad": 2, "precio_unitario": "100.00" },
                { "id_producto": id_prod, "cantidad": 3, "precio_unitario": "100.00" }
            ]
        }))
        .await
        .assert_unprocessable();

    // Verify InventarioResource includes categorias on show
    let inv_show = app
        .get(format!("/api/admin/inventarios/{id_inv}"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    inv_show.assert_ok();
    assert_eq!(inv_show.json()["data"]["categorias"].as_array().unwrap().len(), 1);

    // Verify precio_compra is hidden for read-only viewer and visible for admin
    let lector_rol = create!(Rol {
        nombre: "LectorInventario",
        descripcion: Some("Solo lectura sin costos".to_string()),
    })
    .await?;
    let inv_mod = Modulo::first_where(Modulo::nombre.eq("Inventario")).await?.unwrap();
    create!(PermisoRolModulo {
        id_rol: lector_rol.id_rol,
        id_modulo: inv_mod.id_modulo,
        puede_ver: true,
    })
    .await?;
    let lector = create!(Usuario {
        nombre: "Lector",
        apellidos: "Inv",
        correo: "lector-inv@tienda.local",
        contrasena: "LectorPassword123!",
        estado: "activo",
        password_changed: true,
    })
    .await?;
    create!(UsuarioRol {
        id_usuario: lector.id_usuario,
        id_rol: lector_rol.id_rol,
    })
    .await?;
    let lector_login = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "lector-inv@tienda.local",
            "contrasena": "LectorPassword123!",
        }))
        .await
        .json();
    let lector_token = lector_login["token"].as_str().unwrap().to_string();

    let prod_lector = app
        .get(format!("/api/admin/productos/{id_prod}"))
        .header("authorization", format!("Bearer {lector_token}"))
        .await;
    prod_lector.assert_ok();
    let prod_lector_json = prod_lector.json();
    assert!(prod_lector_json["data"].get("precio_compra").is_none());
    assert_eq!(prod_lector_json["data"]["stock_total"], 5);
    assert_eq!(prod_lector_json["data"]["stock_bajo"], false);
    assert!(prod_lector_json["data"]["categoria"].is_object());

    let prod_admin = app
        .get(format!("/api/admin/productos/{id_prod}"))
        .header("authorization", format!("Bearer {token}"))
        .await;
    assert!(prod_admin.json()["data"].get("precio_compra").is_some());

    Ok(())
}
