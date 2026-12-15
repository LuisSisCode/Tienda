use laravel::prelude::*;

use crate::http::handlers::welcome;

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);
    route.get("/sanctum/csrf-cookie", async || laravel::http::StatusCode::NO_CONTENT);

    route.fallback(async || laravel::abort(404));
}
