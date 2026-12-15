use laravel::auth::Authenticate;
use laravel::http::middleware::Throttle;
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::admin::{auth, dispositivos, roles, usuarios};
use crate::http::middleware::{PqcTokens, check_permission, ensure_active_account, require_token_ability};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route.prefix("/admin").group(|route| {
        route
            .post("/auth/login", auth::login)
            .middleware(Throttle::per_minute(10).bucket("login"));

        route.middleware(Authenticate::via::<PqcTokens>()).group(|route| {
            route.post("/auth/logout", auth::logout);

            route
                .post("/auth/mfa/verify", auth::verify_mfa)
                .middleware(require_token_ability(vec!["mfa-verify"]))
                .middleware(Throttle::per_minute(10).bucket("mfa"));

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
                });
            });
        });
    });
}
