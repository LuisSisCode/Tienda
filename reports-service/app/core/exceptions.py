from fastapi import Request, HTTPException, status
from fastapi.responses import JSONResponse
import logging

logger = logging.getLogger("reports_service")

class LaravelServiceUnavailableException(HTTPException):
    def __init__(self, detail: str = "El servicio de datos de Laravel no está disponible temporalmente"):
        super().__init__(status_code=status.HTTP_502_BAD_GATEWAY, detail={"error": "gateway_error", "message": detail})

class InvalidDateRangeException(HTTPException):
    def __init__(self, detail: str = "El rango de fechas especificado es inválido"):
        super().__init__(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail={"error": "invalid_date_range", "message": detail})

async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error processing {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"error": "internal_server_error", "message": "Ocurrió un error interno al procesar el reporte"}
    )
