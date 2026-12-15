mod handle_inertia_requests;
mod pqc_auth;

use laravel::http::{Next, middleware};
use laravel::prelude::*;

pub use handle_inertia_requests::HandleInertiaRequests;
pub use pqc_auth::{
    PqcTokens, check_permission, ensure_active_account, ensure_password_changed, ensure_store_schedule, has_permission,
    is_administrador, require_token_ability,
};

#[middleware]
pub async fn example_middleware(request: Request, next: Next) -> Response {
    next.run(request).await
}
