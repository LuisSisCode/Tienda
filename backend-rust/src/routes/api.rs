use laravel::auth::Authenticate;
use laravel::http::middleware::Throttle;
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::admin::{
    auth, backup, cajas, categorias_inventario, clientes, compras, config_auditoria, devoluciones, dispositivos,
    finanzas, hardware, inventarios, metodos_pago, notificaciones, productos, reportes, roles, tareas, usuarios,
    ventas,
};
use crate::http::handlers::internal;
use crate::http::middleware::{
    PqcTokens, check_permission, ensure_active_account, ensure_password_changed, ensure_store_schedule,
    require_token_ability,
};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route.prefix("/admin").group(|route| {
        route
            .post("/auth/login", auth::login)
            .middleware(Throttle::per_minute(10).bucket("login"));
        route
            .post("/auth/verify-email", auth::verify_email)
            .middleware(Throttle::per_minute(10).bucket("login"));
        route
            .post("/auth/resend-verification-email", auth::resend_verification_email)
            .middleware(Throttle::per_minute(10).bucket("login"));
        route
            .post("/auth/forgot-password", auth::forgot_password)
            .middleware(Throttle::per_minute(10).bucket("login"));
        route
            .post("/auth/reset-password", auth::reset_password_with_otp)
            .middleware(Throttle::per_minute(10).bucket("login"));
        route
            .post("/auth/recover-master-key", auth::recover_with_master_key)
            .middleware(Throttle::per_minute(10).bucket("login"));

        route.middleware(Authenticate::via::<PqcTokens>()).group(|route| {
            route.post("/auth/logout", auth::logout);

            route
                .post("/auth/mfa/verify", auth::verify_mfa)
                .middleware(require_token_ability(vec!["mfa-verify"]))
                .middleware(Throttle::per_minute(10).bucket("mfa"));
            route
                .post("/auth/mfa/resend-otp", auth::resend_login_otp)
                .middleware(require_token_ability(vec!["mfa-verify"]));

            route.middleware(ensure_active_account).group(|route| {
                route
                    .post("/auth/change-password", auth::change_password)
                    .middleware(require_token_ability(vec!["*", "password-change"]));

                route.middleware(require_token_ability(vec!["*"])).group(|route| {
                    route.get("/auth/me", auth::me);
                    route.get("/auth/mfa/register", auth::register_mfa);
                    route.post("/auth/mfa/confirm", auth::confirm_mfa_registration);
                    route.post("/auth/mfa/disable", auth::disable_mfa);

                    route.get("/perfil/dispositivos-confiables", dispositivos::index);
                    route.delete("/perfil/dispositivos-confiables/{id}", dispositivos::destroy);

                    route
                        .middleware(ensure_password_changed)
                        .middleware(ensure_store_schedule)
                        .group(|route| {
                            route.get("/notificaciones", notificaciones::index);
                            route.post("/notificaciones", notificaciones::store);
                            route.put(
                                "/notificaciones/marcar-todas-leidas",
                                notificaciones::marcar_todas_leidas,
                            );
                            route.put("/notificaciones/{id}/leida", notificaciones::marcar_leida);
                            route.delete("/notificaciones/{id}", notificaciones::destroy);

                            route.get("/reportes/dashboard", reportes::dashboard);
                            route.get("/reportes/resumen-general", reportes::resumen_general);
                            route.get("/reportes/tendencias", reportes::tendencias);

                            route
                                .middleware(check_permission("Usuarios".into(), "puede_ver".into()))
                                .group(|route| {
                                    route.get("/usuarios", usuarios::index);
                                    route.get("/usuarios/{id}", usuarios::show);
                                });

                            route
                                .middleware(check_permission("Usuarios".into(), "puede_crear".into()))
                                .group(|route| {
                                    route.post("/usuarios", usuarios::store);
                                });

                            route
                                .middleware(check_permission("Usuarios".into(), "puede_editar".into()))
                                .group(|route| {
                                    route.put("/usuarios/{id}", usuarios::update_usuario);
                                    route.patch("/usuarios/{id}/activar", usuarios::activar);
                                    route.post("/usuarios/{id}/unlock", usuarios::unlock);
                                    route.post("/usuarios/{id}/reset-password", usuarios::reset_password);
                                    route.post("/usuarios/{id}/activar-manual", usuarios::activar_manualmente);
                                });

                            route
                                .middleware(check_permission("Usuarios".into(), "puede_eliminar".into()))
                                .group(|route| {
                                    route.delete("/usuarios/{id}", usuarios::destroy);
                                });

                            route
                                .middleware(check_permission("RolesPermisos".into(), "puede_ver".into()))
                                .group(|route| {
                                    route.get("/roles", roles::index);
                                    route.get("/roles/{id}", roles::show);
                                });

                            route
                                .middleware(check_permission("RolesPermisos".into(), "puede_editar".into()))
                                .group(|route| {
                                    route.post("/roles", roles::store);
                                    route.put("/roles/{id}/permisos", roles::update_permisos);
                                });

                            route
                                .middleware(check_permission("RolesPermisos".into(), "puede_eliminar".into()))
                                .group(|route| {
                                    route.delete("/roles/{id}", roles::destroy);
                                });

                            route
                                .middleware(check_permission("Inventario".into(), "puede_ver".into()))
                                .group(|route| {
                                    route.get("/productos/buscar-por-codigo/{codigo}", productos::buscar_por_codigo);
                                    route.get("/productos/{id}/codigo-barras", productos::generar_codigo_barras);
                                    route.get("/productos", productos::index);
                                    route.get("/productos/{id}", productos::show);
                                    route.get("/inventarios", inventarios::index);
                                    route.get("/inventarios/{id}", inventarios::show);
                                    route.get("/categorias-inventario", categorias_inventario::index);
                                    route.get("/categorias-inventario/{id}", categorias_inventario::show);
                                    route.get("/compras/saldo-cajas-cerradas", compras::saldo_cajas_cerradas);
                                    route.get("/compras", compras::index);
                                    route.get("/compras/{id}", compras::show);
                                });

                            route
                                .middleware(check_permission("Inventario".into(), "puede_crear".into()))
                                .group(|route| {
                                    route.post("/productos", productos::store);
                                    route.post("/inventarios", inventarios::store);
                                    route.post("/categorias-inventario", categorias_inventario::store);
                                    route.post("/compras", compras::store);
                                });

                            route
                                .middleware(check_permission("Inventario".into(), "puede_editar".into()))
                                .group(|route| {
                                    route.put("/productos/{id}", productos::update_producto);
                                    route.post("/productos/{id}", productos::update_producto);
                                    route.put("/inventarios/{id}", inventarios::update_inventario);
                                    route.post("/inventarios/{id}", inventarios::update_inventario);
                                    route.put("/categorias-inventario/{id}", categorias_inventario::update_categoria);
                                    route.post("/categorias-inventario/{id}", categorias_inventario::update_categoria);
                                    route.put("/compras/{id}", compras::update_compra);
                                    route.patch("/productos/{id}/activar", productos::activar);
                                    route.patch("/inventarios/{id}/activar", inventarios::activar);
                                    route.patch("/categorias-inventario/{id}/activar", categorias_inventario::activar);
                                });

                            route
                                .middleware(check_permission("Inventario".into(), "puede_eliminar".into()))
                                .group(|route| {
                                    route.delete("/productos/{id}", productos::destroy);
                                    route.delete("/inventarios/{id}", inventarios::destroy);
                                    route.delete("/categorias-inventario/{id}", categorias_inventario::destroy);
                                    route.delete("/compras/{id}", compras::destroy);
                                });

                            route
                                .middleware(check_permission("Ventas".into(), "puede_ver".into()))
                                .group(|route| {
                                    route.get("/ventas", ventas::index);
                                    route.get("/ventas/{id}", ventas::show);
                                    route.get("/ventas/{id}/boleta", ventas::imprimir_boleta);
                                    route.get("/clientes", clientes::index);
                                    route.get("/clientes/{id}", clientes::show);
                                    route.get("/metodos-pago", metodos_pago::index);
                                    route.get("/metodos-pago/{id}", metodos_pago::show);
                                    route.get("/cajas", cajas::index);
                                    route.get("/cajas/activa", cajas::activa);
                                    route.get("/cajas/{id}/resumen", cajas::resumen);
                                    route.get("/cajas/{id}/pdf", cajas::descargar_pdf);
                                    route.get("/devoluciones", devoluciones::index);
                                    route.get("/devoluciones/{id}", devoluciones::show);
                                });

                            route
                                .middleware(check_permission("Ventas".into(), "puede_crear".into()))
                                .group(|route| {
                                    route.post("/ventas", ventas::store);
                                    route.post("/clientes", clientes::store);
                                    route.post("/metodos-pago", metodos_pago::store);
                                    route.post("/cajas/abrir", cajas::abrir);
                                    route.post("/cajas/movimientos", cajas::registrar_movimiento);
                                });

                            route
                                .middleware(check_permission("Ventas".into(), "puede_editar".into()))
                                .group(|route| {
                                    route.put("/clientes/{id}", clientes::update_cliente);
                                    route.patch("/clientes/{id}/activar", clientes::activar);
                                    route.put("/metodos-pago/{id}", metodos_pago::update_metodo);
                                    route.patch("/metodos-pago/{id}/activar", metodos_pago::activar);
                                    route.post("/cajas/cerrar", cajas::cerrar);
                                });

                            route
                                .middleware(check_permission("Ventas".into(), "puede_eliminar".into()))
                                .group(|route| {
                                    route.delete("/clientes/{id}", clientes::destroy);
                                    route.delete("/metodos-pago/{id}", metodos_pago::destroy);
                                });

                            route
                                .middleware(check_permission("Ventas".into(), "puede_revertir".into()))
                                .group(|route| {
                                    route.post("/ventas/{id}/revert", ventas::revert);
                                    route.delete("/ventas/{id}", ventas::destroy);
                                    route.post("/ventas/{id}/devolucion", devoluciones::store);
                                });

                            route
                                .middleware(check_permission("Finanzas".into(), "puede_ver".into()))
                                .group(|route| {
                                    route.get("/finanzas/movimientos", finanzas::movimientos_index);
                                    route.get("/finanzas/balance", finanzas::balance);
                                    route.get("/categorias-financieras", finanzas::categorias_index);
                                    route.get("/categorias-financieras/{id}", finanzas::categorias_show);

                                    route.get("/reportes/libro-caja", reportes::libro_caja);
                                    route.get("/reportes/resumen-financiero", reportes::reporte_financiero);
                                    route.get("/reportes/desempeno-ventas", reportes::desempeno_ventas);
                                    route.get("/reportes/ventas", reportes::reporte_ventas);
                                    route.get("/reportes/categorias", reportes::reporte_categorias);
                                    route.get("/reportes/productos", reportes::reporte_productos);
                                    route.get("/reportes/inventario", reportes::reporte_inventario);
                                    route.get("/reportes/clientes", reportes::reporte_clientes);
                                    route.get("/reportes/financiero", reportes::reporte_financiero);
                                    route.get("/reportes/caja", reportes::libro_caja);
                                    route.get("/reportes/usuarios", reportes::reporte_usuarios);
                                    route.get("/reportes/rentabilidad", reportes::rentabilidad);
                                    route.get("/reportes/auditoria", reportes::reporte_auditoria);

                                    route.get("/reportes/v2/resumen", reportes::resumen_general);
                                    route.get("/reportes/v2/ventas", reportes::reporte_ventas);
                                    route.get("/reportes/v2/financiero", reportes::reporte_financiero);
                                    route.get("/reportes/v2/productos", reportes::reporte_productos);

                                    route.post("/tareas", tareas::store);
                                    route.get("/tareas/{task_id}", tareas::show);
                                    route.post("/tareas/{task_id}/procesar", tareas::procesar);
                                    route.get("/tareas/{task_id}/descargar", tareas::descargar);
                                });

                            route
                                .middleware(check_permission("Finanzas".into(), "puede_crear".into()))
                                .group(|route| {
                                    route.post("/finanzas/movimientos", finanzas::movimientos_store);
                                    route.post("/categorias-financieras", finanzas::categorias_store);
                                });

                            route
                                .middleware(check_permission("Finanzas".into(), "puede_editar".into()))
                                .group(|route| {
                                    route.put("/categorias-financieras/{id}", finanzas::categorias_update);
                                });

                            route
                                .middleware(check_permission("Finanzas".into(), "puede_eliminar".into()))
                                .group(|route| {
                                    route.delete("/categorias-financieras/{id}", finanzas::categorias_destroy);
                                });

                            route
                                .middleware(check_permission("Configuracion".into(), "puede_ver".into()))
                                .group(|route| {
                                    route.get("/modulos", config_auditoria::modulos_index);
                                    route.get("/auditorias", config_auditoria::auditoria_index);
                                    route.get("/auditorias-seguridad", config_auditoria::auditoria_seguridad_index);
                                    route.get("/auditorias/{id}", config_auditoria::auditoria_show);
                                    route.get("/configuraciones", config_auditoria::config_index);
                                    route.get("/respaldo/exportar", backup::exportar);
                                    route.get("/respaldo/descargar/{filename}", backup::descargar);
                                });

                            route
                                .middleware(check_permission("Configuracion".into(), "puede_editar".into()))
                                .group(|route| {
                                    route.put("/configuraciones/{clave}", config_auditoria::config_update);
                                    route.post("/respaldo/importar", backup::importar);
                                });

                            route.get("/hardware/printers", hardware::get_printers);
                            route.get("/hardware/config", hardware::get_config);
                            route.post("/hardware/config", hardware::save_config);
                            route.post("/hardware/set-default-printer", hardware::set_default_printer);
                            route.post("/hardware/prepare-print", hardware::prepare_print);
                            route.post("/hardware/clear-print-queue", hardware::clear_print_queue);
                            route.post("/hardware/qz-sign", hardware::sign_qz);
                            route.get("/hardware/qz-cert", hardware::get_qz_cert);
                        });
                });
            });
        });
    });

    route
        .prefix("/internal/reportes-data")
        .middleware(internal::verify_internal_service_key)
        .group(|route| {
            route.get("/ventas", internal::ventas);
            route.get("/alquileres", internal::alquileres);
            route.get("/productos", internal::productos);
            route.get("/financiero", internal::financiero);
            route.get("/general", internal::general);
            route.get("/dashboard", internal::general);
        });
}
