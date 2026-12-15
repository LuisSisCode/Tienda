# Guía de Administración de Migraciones — American Gianna

Este repositorio mantiene dos arquitecturas de migraciones para la base de datos PostgreSQL:

---

## 1. Historial Incremental (51 Migraciones) — Entornos Existentes
- **Ubicación**: [backend/database/migrations/](file:///d:/Proyect/amercian-giana/backend/database/migrations)
- **Uso exclusivo para**: Entornos de desarrollo local y servidores donde el proyecto ya ha sido instalado y cuenta con datos de producción o pruebas activas.
- **Funcionamiento**: Conserva la secuencia cronológica de 51 migraciones (`2026_07_15_000000` hasta `2026_07_22_000000`). No se debe reescribir ni eliminar ningún archivo de esta carpeta para evitar conflictos con la tabla `migrations` existente.

```bash
# En un entorno existente, las migraciones se ejecutan de forma normal:
php artisan migrate
```

---

## 2. Set Consolidado por Dominio (9 Migraciones) — Entornos Nuevos / Staging / CI
- **Ubicación**: [backend/database/migrations_consolidated/](file:///d:/Proyect/amercian-giana/backend/database/migrations_consolidated)
- **Uso exclusivo para**: Instalaciones desde cero, instancias limpias de Docker, pipelines de Integración Continua (CI/CD) y nuevos entornos de staging/desarrollo.
- **Estructura por Dominio**:

| Archivo | Dominio / Descripción |
| :--- | :--- |
| `0001_create_extensions_and_enum_types.php` | Extensión `pg_trgm`, secuencia `seq_numero_boleta` y los 10 tipos ENUM nativos. |
| `0002_create_catalog_tables.php` | Catálogos base: `roles`, `modulos`, `inventarios`, `categoria_inventarios`, `marca_p`, `tallas`, `colores`, `metodo_pago`, `categoria_financiero`. |
| `0003_create_usuarios_and_auth.php` | `usuarios`, `usuario_rol`, `permisos_rol_modulo`, `personal_access_tokens`, `historial_passwords`, `auditoria_seguridad`. |
| `0004_create_productos_and_variantes.php` | `productos`, `variantes_producto` (con `id_talla`/`id_color` FK), `piezas_unicas`, `fotos_producto` (con CHECK de origen). |
| `0005_create_ventas_and_cajas.php` | `clientes`, `cajas` (con CHECK y partial UNIQUE), `ventas` (con numeración `seq_numero_boleta`), `detalle_venta`. |
| `0006_create_alquileres.php` | `garantias_alquiler`, `alquileres`, `detalle_alquileres`. |
| `0007_create_finanzas.php` | `movimiento_financiero` (con CHECK), `compras`, `detalle_compras`. |
| `0008_create_configuracion_and_auditoria.php` | `configuracion`, `auditoria` (con `accion` varchar(30) y btree compuestos). |
| `0009_create_functions_and_views.php` | Funciones PL/pgSQL (`fn_es_admin`, `fn_revertir_venta`, etc.), vistas estándar y la vista materializada `mv_catalogo_web`. |

```bash
# Para inicializar una base de datos nueva utilizando el set consolidado:
php artisan migrate --path=database/migrations_consolidated --seed
```

---

## Certificación del Esquema Consolidado
- **Verificación Aislada**: El set consolidado ha sido validado en la base de datos `american_giana_migration_test`.
- **Diferencia Estructural**: 0 diferencias estructurales respecto al `pg_dump` oficial de referencia.
- **Suite de Pruebas**: **19/19 tests pasados (69 aserciones)** al ejecutarse sobre el esquema consolidado.
