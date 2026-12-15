pub mod compras;
pub mod ventas;

use laravel::http::StatusCode;
use laravel::prelude::*;

use crate::http::handlers::admin::responses::json_error;

pub enum ActionError {
    NotFound(String),
    Forbidden(String),
    Business(String),
    Internal(laravel::Error),
}

impl From<laravel::Error> for ActionError {
    fn from(err: laravel::Error) -> Self {
        Self::Internal(err)
    }
}

impl ActionError {
    pub fn into_response(self) -> laravel::Result<Response> {
        match self {
            Self::NotFound(msg) => Ok(json_error(StatusCode::NOT_FOUND, &msg)),
            Self::Forbidden(msg) => Ok(json_error(StatusCode::FORBIDDEN, &msg)),
            Self::Business(msg) => Ok(json_error(StatusCode::UNPROCESSABLE_ENTITY, &msg)),
            Self::Internal(err) => Err(err),
        }
    }
}
