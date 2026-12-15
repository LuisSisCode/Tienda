use laravel::http::StatusCode;
use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

pub fn json_error(status: StatusCode, message: &str) -> Response {
    Response::new((
        status,
        Json(json!({
            "success": false,
            "message": message,
        })),
    ))
}

pub fn json_ok_data(data: impl Serialize) -> Response {
    Response::new(Json(json!({
        "success": true,
        "data": data,
    })))
}

pub fn json_created(message: &str, data: impl Serialize) -> Response {
    Response::new((
        StatusCode::CREATED,
        Json(json!({
            "success": true,
            "message": message,
            "data": data,
        })),
    ))
}

pub fn paginate_vec<T>(items: Vec<T>, page: Option<usize>, per_page: Option<usize>) -> (Vec<T>, serde_json::Value) {
    let total = items.len();
    let per_page_val = per_page.unwrap_or(50).clamp(1, 200);
    let last_page = total.div_ceil(per_page_val).max(1);
    let current_page = page.unwrap_or(1).max(1);
    let start = (current_page - 1).saturating_mul(per_page_val);
    let slice: Vec<T> = items.into_iter().skip(start).take(per_page_val).collect();

    let meta = json!({
        "current_page": current_page,
        "per_page": per_page_val,
        "total": total,
        "last_page": last_page,
    });
    (slice, meta)
}
