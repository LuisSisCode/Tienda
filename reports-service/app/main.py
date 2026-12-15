from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.exceptions import global_exception_handler
from app.routers import reportes

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Microservicio independiente de analítica y reportes con FastAPI y Pandas para American Giana",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json"
)

# Configuración de CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Manejador de excepciones no controladas
app.add_exception_handler(Exception, global_exception_handler)

# Endpoint público de verificación de salud
@app.get("/health", tags=["Salud del Sistema"], summary="Health Check")
async def health_check():
    return {
        "status": "healthy",
        "service": settings.app_name,
        "environment": settings.app_env,
        "version": "1.0.0"
    }

# Montaje de los routers protegidos
app.include_router(reportes.router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.host, port=settings.port, reload=settings.debug)
