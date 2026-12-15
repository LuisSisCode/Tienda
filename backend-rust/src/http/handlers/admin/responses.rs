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
