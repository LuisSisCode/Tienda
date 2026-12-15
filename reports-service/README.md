# Microservicio de Reportes y Analítica — American Giana (Python + FastAPI)

Microservicio asíncrono e independiente para la generación, agregación pesada (Pandas), cálculo comparativo (YoY, MoM) y exportación (Excel/PDF) de los reportes del sistema **American Giana**.

---

## 🏗️ Arquitectura y Tecnologías

- **Framework**: FastAPI (asíncrono, OpenAPI Swagger automático en `/docs`).
- **Motor de Analítica**: `pandas` y `numpy` para agregaciones y cálculos vectorizados.
- **Formato de Exportación**: `openpyxl` (Excel) y `reportlab` (PDF) en flujos de memoria (`io.BytesIO`).
- **Seguridad**: Autenticación servicio a servicio vía cabecera `X-Internal-API-Key`.
- **Acceso a Datos**: Vía HTTP asíncrono con `httpx` hacia endpoints internos de Laravel (`/internal/reportes-data/*`).

---

## 🚀 Instalación y Puesta en Marcha

### 1. Requisitos
- Python 3.10+
- Dependencias de `requirements.txt`

### 2. Instalación de dependencias
```bash
pip install -r requirements.txt
```

### 3. Variables de Entorno (`.env`)
```ini
APP_NAME="American Giana - Reports Microservice"
APP_ENV=development
DEBUG=true
PORT=8001
HOST=0.0.0.0

# Seguridad de comunicación inter-servicio
INTERNAL_API_KEY=american_giana_internal_secret_key_2026

# Conexión al Backend Laravel
LARAVEL_BASE_URL=http://localhost:8000
LARAVEL_API_KEY=laravel_internal_secret_key_2026
LARAVEL_TIMEOUT_SECONDS=15
```

### 4. Ejecución del Servidor
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

- Documentación interactiva Swagger: [http://localhost:8001/docs](http://localhost:8001/docs)
- Health Check: [http://localhost:8001/health](http://localhost:8001/health)

---

## 📡 Endpoints Disponibles

Todos los endpoints bajo `/reportes/*` requieren la cabecera:
```http
X-Internal-API-Key: american_giana_internal_secret_key_2026
```

| Método | Endpoint | Descripción | Parámetros Principales |
|---|---|---|---|
| `GET` | `/reportes/general` | Resumen General / Dashboard Ejecutivo | `fecha_inicio`, `fecha_fin` |
| `GET` | `/reportes/ventas` | Reporte de Ventas con KPIs y Donuts | `fecha_inicio`, `fecha_fin`, `id_usuario`, `granularidad`, `page`, `per_page` |
| `GET` | `/reportes/ventas/exportar` | Exportación de Ventas (Excel/PDF) | `formato=excel\|pdf`, `fecha_inicio`, `fecha_fin` |
| `GET` | `/reportes/alquileres` | Reporte de Alquileres, Atrasados y Multas | `fecha_inicio`, `fecha_fin`, `id_usuario`, `granularidad`, `page`, `per_page` |
| `GET` | `/reportes/alquileres/exportar` | Exportación de Alquileres (Excel/PDF) | `formato=excel\|pdf`, `fecha_inicio`, `fecha_fin` |
| `GET` | `/reportes/productos` | Reporte de Rendimiento y Stock de Productos | `fecha_inicio`, `fecha_fin`, `id_categoria`, `page`, `per_page` |
| `GET` | `/reportes/productos/exportar` | Exportación de Productos (Excel/PDF) | `formato=excel\|pdf`, `fecha_inicio`, `fecha_fin` |

---

## 🧪 Pruebas Unitarias

Ejecución de la suite completa de pruebas:
```bash
pytest
```
