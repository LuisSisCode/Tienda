use app::models::{Modulo, PermisoRolModulo, Rol, Usuario, UsuarioRol};
use app::seeders::seed_rbac_defaults;
use laravel::model::create;
use laravel::testing::prelude::*;
use totp_rs::{Algorithm, Builder};

fn decode_b32(input: &str) -> Vec<u8> {
    let mut out = Vec::new();
    let mut buffer: u32 = 0;
    let mut bits = 0;
    for ch in input.trim().bytes() {
        let val = match ch {
            b'A'..=b'Z' => ch - b'A',
            b'2'..=b'7' => ch - b'2' + 26,
            _ => continue,
        };
        buffer = (buffer << 5) | u32::from(val);
        bits += 5;
        if bits >= 8 {
            bits -= 8;
            out.push(((buffer >> bits) & 0xFF) as u8);
        }
    }
    out
}

async fn create_admin_user(email: &str) -> laravel::Result<Usuario> {
    let admin_rol = seed_rbac_defaults().await?;
    let admin = create!(Usuario {
        nombre: "Admin",
        apellidos: "PQC",
        correo: email,
        contrasena: "SuperSecurePassword123!",
        estado: "activo",
        password_changed: true,
        cargo: Some("Administrador".to_string()),
    })
    .await?;

    create!(UsuarioRol {
        id_usuario: admin.id_usuario,
        id_rol: admin_rol.id_rol,
    })
    .await?;

    Ok(admin)
}

#[laravel::test]
async fn pqc_login_me_and_logout_revoke_token(app: Application) -> laravel::Result<()> {
    let _admin = create_admin_user("pqc-admin@tienda.local").await?;

    let login_res = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "pqc-admin@tienda.local",
            "contrasena": "SuperSecurePassword123!",
        }))
        .await;

    login_res.assert_ok();
    let body: serde_json::Value = login_res.json();
    assert_eq!(body["success"], true);
    assert_eq!(body["pqc_algorithm"], "ML-DSA-65");
    let token = body["token"].as_str().expect("token should be present").to_string();
    assert!(token.starts_with("tpqc_"));

    app.get("/api/admin/auth/me")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    app.get("/api/admin/auth/me")
        .header("authorization", "Bearer tpqc_tampered_invalid_token")
        .await
        .assert_unauthorized();

    app.post("/api/admin/auth/logout")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_ok();

    app.get("/api/admin/auth/me")
        .header("authorization", format!("Bearer {token}"))
        .await
        .assert_unauthorized();

    Ok(())
}

#[laravel::test]
async fn rbac_enforces_permissions_for_usuarios_and_roles(app: Application) -> laravel::Result<()> {
    let _admin = create_admin_user("rbac-admin@tienda.local").await?;

    let vendedor_rol = create!(Rol {
        nombre: "Vendedor",
        descripcion: Some("Solo ventas".to_string()),
    })
    .await?;
    let ventas_mod = Modulo::first_where(Modulo::nombre.eq("Ventas"))
        .await?
        .expect("Ventas module seeded");
    create!(PermisoRolModulo {
        id_rol: vendedor_rol.id_rol,
        id_modulo: ventas_mod.id_modulo,
        puede_ver: true,
    })
    .await?;

    let vendedor = create!(Usuario {
        nombre: "Laura",
        apellidos: "Ventas",
        correo: "vendedor@tienda.local",
        contrasena: "VendorPassword123!",
        estado: "activo",
        password_changed: true,
    })
    .await?;
    create!(UsuarioRol {
        id_usuario: vendedor.id_usuario,
        id_rol: vendedor_rol.id_rol,
    })
    .await?;

    let vendedor_login: serde_json::Value = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "vendedor@tienda.local",
            "contrasena": "VendorPassword123!",
        }))
        .await
        .json();
    let vendedor_token = vendedor_login["token"].as_str().unwrap().to_string();

    app.get("/api/admin/usuarios")
        .header("authorization", format!("Bearer {vendedor_token}"))
        .await
        .assert_forbidden();

    let admin_login: serde_json::Value = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "rbac-admin@tienda.local",
            "contrasena": "SuperSecurePassword123!",
        }))
        .await
        .json();
    let admin_token = admin_login["token"].as_str().unwrap().to_string();

    let created_user = app
        .post("/api/admin/usuarios")
        .header("authorization", format!("Bearer {admin_token}"))
        .json(json!({
            "nombre": "Carlos",
            "apellidos": "Nuevo",
            "correo": "carlos@tienda.local",
            "cargo": "Cajero",
            "roles": ["Vendedor"],
        }))
        .await;
    created_user.assert_created();

    let created_role = app
        .post("/api/admin/roles")
        .header("authorization", format!("Bearer {admin_token}"))
        .json(json!({
            "nombre": "Supervisor",
            "descripcion": "Supervisa caja",
        }))
        .await;
    created_role.assert_created();

    Ok(())
}

#[laravel::test]
async fn mfa_and_pqc_trusted_devices_work_end_to_end(app: Application) -> laravel::Result<()> {
    let _admin = create_admin_user("mfa-admin@tienda.local").await?;

    let login_res: serde_json::Value = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "mfa-admin@tienda.local",
            "contrasena": "SuperSecurePassword123!",
        }))
        .await
        .json();
    let token = login_res["token"].as_str().unwrap().to_string();

    let reg_res = app
        .get("/api/admin/auth/mfa/register")
        .header("authorization", format!("Bearer {token}"))
        .await;
    reg_res.assert_ok();
    let reg_body: serde_json::Value = reg_res.json();
    let secret = reg_body["secret"].as_str().unwrap().to_string();

    let totp = Builder::new()
        .with_algorithm(Algorithm::SHA1)
        .with_secret(decode_b32(&secret))
        .build()
        .unwrap();
    let code = totp.generate_current().to_string();

    app.post("/api/admin/auth/mfa/confirm")
        .header("authorization", format!("Bearer {token}"))
        .json(json!({ "otp_code": code }))
        .await
        .assert_ok();

    let mfa_login = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "mfa-admin@tienda.local",
            "contrasena": "SuperSecurePassword123!",
        }))
        .await;
    mfa_login.assert_ok();
    let mfa_body: serde_json::Value = mfa_login.json();
    assert_eq!(mfa_body["requires_mfa"], true);
    let mfa_token = mfa_body["mfa_token"].as_str().unwrap().to_string();

    let verify_code = totp.generate_current().to_string();
    let verify_res = app
        .post("/api/admin/auth/mfa/verify")
        .header("authorization", format!("Bearer {mfa_token}"))
        .json(json!({
            "otp_code": verify_code,
            "remember_device": true,
        }))
        .await;
    verify_res.assert_ok();
    let verify_body: serde_json::Value = verify_res.json();
    let full_token = verify_body["token"].as_str().unwrap().to_string();

    let devices_res = app
        .get("/api/admin/perfil/dispositivos-confiables")
        .header("authorization", format!("Bearer {full_token}"))
        .await;
    devices_res.assert_ok();
    let devices_body: serde_json::Value = devices_res.json();
    let devices = devices_body["data"].as_array().unwrap();
    assert_eq!(devices.len(), 1);
    assert_eq!(devices[0]["pqc_signed"], true);

    let dev_id = devices[0]["id_dispositivo"].as_i64().unwrap();
    app.delete(format!("/api/admin/perfil/dispositivos-confiables/{dev_id}"))
        .header("authorization", format!("Bearer {full_token}"))
        .await
        .assert_ok();

    Ok(())
}

#[laravel::test]
async fn mfa_and_password_change_tokens_cannot_bypass_protected_routes(app: Application) -> laravel::Result<()> {
    let admin = create_admin_user("ability-admin@tienda.local").await?;

    // 1. Force password_changed = false and verify restricted token
    let mut admin_mut = admin;
    laravel::model::update!(admin_mut {
        password_changed: false,
    })
    .await?;

    let login_pw: serde_json::Value = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "ability-admin@tienda.local",
            "contrasena": "SuperSecurePassword123!",
        }))
        .await
        .json();
    assert_eq!(login_pw["requires_password_change"], true);
    let pw_token = login_pw["token"].as_str().unwrap().to_string();

    app.get("/api/admin/auth/me")
        .header("authorization", format!("Bearer {pw_token}"))
        .await
        .assert_forbidden();

    app.get("/api/admin/usuarios")
        .header("authorization", format!("Bearer {pw_token}"))
        .await
        .assert_forbidden();

    let changed = app
        .post("/api/admin/auth/change-password")
        .header("authorization", format!("Bearer {pw_token}"))
        .json(json!({
            "contrasena_actual": "SuperSecurePassword123!",
            "nueva_contrasena": "NewSuperSecurePassword456!",
        }))
        .await;
    changed.assert_ok();
    let changed_body: serde_json::Value = changed.json();
    let full_token = changed_body["token"].as_str().unwrap().to_string();

    app.get("/api/admin/auth/me")
        .header("authorization", format!("Bearer {full_token}"))
        .await
        .assert_ok();

    // 2. Enable MFA and verify mfa_token cannot access /me or /usuarios
    let reg_body: serde_json::Value = app
        .get("/api/admin/auth/mfa/register")
        .header("authorization", format!("Bearer {full_token}"))
        .await
        .json();
    let secret = reg_body["secret"].as_str().unwrap().to_string();
    let totp = Builder::new()
        .with_algorithm(Algorithm::SHA1)
        .with_secret(decode_b32(&secret))
        .build()
        .unwrap();
    let code = totp.generate_current().to_string();
    app.post("/api/admin/auth/mfa/confirm")
        .header("authorization", format!("Bearer {full_token}"))
        .json(json!({ "otp_code": code }))
        .await
        .assert_ok();

    let mfa_login: serde_json::Value = app
        .post("/api/admin/auth/login")
        .json(json!({
            "correo": "ability-admin@tienda.local",
            "contrasena": "NewSuperSecurePassword456!",
        }))
        .await
        .json();
    let mfa_token = mfa_login["mfa_token"].as_str().unwrap().to_string();

    app.get("/api/admin/auth/me")
        .header("authorization", format!("Bearer {mfa_token}"))
        .await
        .assert_forbidden();

    app.get("/api/admin/usuarios")
        .header("authorization", format!("Bearer {mfa_token}"))
        .await
        .assert_forbidden();

    // 3. Single-use mfa_token: verify succeeds once, replay fails with 401
    let verify_code = totp.generate_current().to_string();
    app.post("/api/admin/auth/mfa/verify")
        .header("authorization", format!("Bearer {mfa_token}"))
        .json(json!({ "otp_code": verify_code }))
        .await
        .assert_ok();

    app.post("/api/admin/auth/mfa/verify")
        .header("authorization", format!("Bearer {mfa_token}"))
        .json(json!({ "otp_code": verify_code }))
        .await
        .assert_unauthorized();

    // 4. Password change requires current password and blocks reusing current or old passwords
    app.post("/api/admin/auth/change-password")
        .header("authorization", format!("Bearer {full_token}"))
        .json(json!({
            "contrasena_actual": "WrongCurrentPassword123!",
            "nueva_contrasena": "ThirdValidPassword789!",
        }))
        .await
        .assert_unprocessable();

    app.post("/api/admin/auth/change-password")
        .header("authorization", format!("Bearer {full_token}"))
        .json(json!({
            "contrasena_actual": "NewSuperSecurePassword456!",
            "nueva_contrasena": "NewSuperSecurePassword456!",
        }))
        .await
        .assert_unprocessable();

    app.post("/api/admin/auth/change-password")
        .header("authorization", format!("Bearer {full_token}"))
        .json(json!({
            "contrasena_actual": "NewSuperSecurePassword456!",
            "nueva_contrasena": "SuperSecurePassword123!",
        }))
        .await
        .assert_unprocessable();

    Ok(())
}
