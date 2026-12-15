<?php

use App\Http\Controllers\Admin\Auth\AuthController;
use App\Http\Controllers\Admin\ProductoController;
use App\Http\Controllers\Admin\VarianteController;
use App\Http\Controllers\Admin\PiezaUnicaController;
use App\Http\Controllers\Admin\VentaController;
use App\Http\Controllers\Admin\AlquilerController;
use App\Http\Controllers\Admin\CajaController;
use App\Http\Controllers\Admin\FinanzasController;
use App\Http\Controllers\Admin\ReporteController;
use App\Http\Controllers\Admin\UsuarioController;
use App\Http\Controllers\Admin\RolPermisoController;
use App\Http\Controllers\Admin\InventarioController;
use App\Http\Controllers\Admin\CategoriaInventarioController;
use App\Http\Controllers\Admin\ClienteController;
use App\Http\Controllers\Admin\MetodoPagoController;
use App\Http\Controllers\Admin\CategoriaFinancieroController;
use App\Http\Controllers\Admin\AuditoriaController;
use App\Http\Controllers\Admin\ConfiguracionController;
use App\Http\Controllers\Admin\ModuloController;
use App\Http\Controllers\Admin\CompraController;
use App\Http\Controllers\Admin\MarcaController;
use App\Http\Controllers\Admin\ColorController;
use App\Http\Controllers\Admin\DevolucionController;
use App\Http\Controllers\Admin\Reportes\ReporteVentasController;
use App\Http\Controllers\Admin\Reportes\ReporteAlquileresController;
use App\Http\Controllers\Admin\Reportes\ReporteFinancieroController;
use App\Http\Controllers\Admin\Reportes\ReporteProductosController;
use App\Http\Controllers\Admin\NotificacionController;
use App\Http\Controllers\Admin\HardwareController;
use App\Http\Controllers\Admin\HeroSlideController;
use App\Http\Controllers\Admin\ColeccionController;
use Illuminate\Support\Facades\Route;

// Public Auth Route
Route::post('/auth/login', [AuthController::class, 'login'])
    ->middleware('throttle:login');
Route::post('/auth/google-login', [AuthController::class, 'loginWithGoogle'])
    ->middleware('throttle:login');
Route::post('/auth/verify-email', [AuthController::class, 'verifyEmail'])
    ->middleware('throttle:login');
Route::post('/auth/resend-verification-email', [AuthController::class, 'resendVerificationEmail'])
    ->middleware('throttle:login');
Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword'])
    ->middleware('throttle:login');
Route::post('/auth/reset-password', [AuthController::class, 'resetPasswordWithOtp'])
    ->middleware('throttle:login');
Route::post('/auth/recover-master-key', [AuthController::class, 'recoverWithMasterKey'])
    ->middleware('throttle:login');

// Protected Auth Routes
Route::middleware(['extract_mfa_token', 'auth:sanctum'])->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/auth/mfa/verify', [AuthController::class, 'verifyMfa']);
    Route::post('/auth/mfa/resend-otp', [AuthController::class, 'resendLoginOtp']);

    Route::middleware('ensure_active_account')->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/change-password', [AuthController::class, 'changePassword']);
        Route::get('/auth/mfa/register', [AuthController::class, 'registerMfa']);
        Route::post('/auth/mfa/confirm', [AuthController::class, 'confirmMfaRegistration']);
        Route::post('/auth/mfa/disable', [AuthController::class, 'disableMfa']);

        // Gestión de Dispositivos de Confianza
        Route::get('/perfil/dispositivos-confiables', [\App\Http\Controllers\Admin\DispositivoConfiableController::class, 'index']);
        Route::delete('/perfil/dispositivos-confiables/{id}', [\App\Http\Controllers\Admin\DispositivoConfiableController::class, 'destroy']);
    });

    Route::middleware(['ensure_password_changed', 'ensure_store_schedule'])->group(function () {
        // Módulo Inventario
        Route::middleware('check_permission:Inventario,puede_ver')->group(function () {
            Route::get('/productos/buscar-por-codigo/{codigo}', [ProductoController::class, 'buscarPorCodigo']);
            Route::get('/productos/{producto}/codigo-barras', [ProductoController::class, 'generarCodigoBarras']);
            Route::get('/productos', [ProductoController::class, 'index']);
            Route::get('/productos/{producto}', [ProductoController::class, 'show']);
            Route::get('/variantes', [VarianteController::class, 'index']);
            Route::get('/variantes/{variante}', [VarianteController::class, 'show']);
            Route::get('/piezas', [PiezaUnicaController::class, 'index']);
            Route::get('/piezas/{pieza}', [PiezaUnicaController::class, 'show']);
            Route::get('/inventarios', [InventarioController::class, 'index']);
            Route::get('/inventarios/{inventario}', [InventarioController::class, 'show']);
            Route::get('/categorias-inventario', [CategoriaInventarioController::class, 'index']);
            Route::get('/categorias-inventario/{categoria_inventario}', [CategoriaInventarioController::class, 'show']);
            Route::get('/compras/saldo-cajas-cerradas', [CompraController::class, 'saldoCajasCerradas']);
            Route::get('/compras', [CompraController::class, 'index'])
                ->middleware('throttle:60,1'); // LOW-1: limitar scraping masivo
            Route::get('/compras/{compra}', [CompraController::class, 'show']);
            Route::get('/marcas', [MarcaController::class, 'index']);
            Route::get('/tallas', function () {
                return response()->json(\DB::table('tallas')->get(['id_talla as id', 'tipo_talla', 'valor']));
            });
            Route::get('/colores', [ColorController::class, 'index']);
        });
        
        Route::middleware('check_permission:Inventario,puede_crear')->group(function () {
            Route::post('/productos', [ProductoController::class, 'store']);
            Route::post('/variantes', [VarianteController::class, 'store'])
                ->middleware('throttle:variantes-escritura');
            Route::post('/piezas', [PiezaUnicaController::class, 'store']);
            Route::post('/inventarios', [InventarioController::class, 'store']);
            Route::post('/categorias-inventario', [CategoriaInventarioController::class, 'store']);
            Route::post('/compras', [CompraController::class, 'store'])
                ->middleware('throttle:10,1'); // HIGH-1: máx 10 compras/min por usuario
            Route::post('/marcas', [MarcaController::class, 'store'])
                ->middleware('throttle:30,1');
            Route::post('/colores', [ColorController::class, 'store'])
                ->middleware('throttle:30,1');
        });
        
        Route::middleware('check_permission:Inventario,puede_editar')->group(function () {
            Route::match(['put', 'post'], '/productos/{producto}', [ProductoController::class, 'update']);
            Route::match(['put', 'post'], '/variantes/{variante}', [VarianteController::class, 'update'])
                ->middleware('throttle:variantes-escritura');
            Route::match(['put', 'post'], '/piezas/{pieza}', [PiezaUnicaController::class, 'update']);
            Route::match(['put', 'post'], '/inventarios/{inventario}', [InventarioController::class, 'update']);
            Route::match(['put', 'post'], '/categorias-inventario/{categoria_inventario}', [CategoriaInventarioController::class, 'update']);
            Route::put('/compras/{compra}', [CompraController::class, 'update']);
            Route::patch('/productos/{producto}/activar', [ProductoController::class, 'activar']);
            Route::patch('/variantes/{variante}/activar', [VarianteController::class, 'activar']);
            Route::patch('/piezas/{pieza}/activar', [PiezaUnicaController::class, 'activar']);
            Route::patch('/inventarios/{inventario}/activar', [InventarioController::class, 'activar']);
            Route::patch('/categorias-inventario/{categoria_inventario}/activar', [CategoriaInventarioController::class, 'activar']);
        });
        
        Route::middleware('check_permission:Inventario,puede_eliminar')->group(function () {
            Route::delete('/productos/{producto}', [ProductoController::class, 'destroy']);
            Route::delete('/variantes/{variante}', [VarianteController::class, 'destroy'])
                ->middleware('throttle:variantes-escritura');
            Route::delete('/piezas/{pieza}', [PiezaUnicaController::class, 'destroy']);
            Route::delete('/inventarios/{inventario}', [InventarioController::class, 'destroy']);
            Route::delete('/categorias-inventario/{categoria_inventario}', [CategoriaInventarioController::class, 'destroy']);
            Route::delete('/compras/{compra}', [CompraController::class, 'destroy']);
        });

        // Módulo Ventas
        Route::middleware('check_permission:Ventas,puede_ver')->group(function () {
            Route::get('/ventas', [VentaController::class, 'index']);
            Route::get('/ventas/{venta}', [VentaController::class, 'show']);
            Route::get('/clientes', [ClienteController::class, 'index']);
            Route::get('/clientes/{id}', [ClienteController::class, 'show']);
            Route::get('/metodos-pago', [MetodoPagoController::class, 'index']);
            Route::get('/metodos-pago/{metodo_pago}', [MetodoPagoController::class, 'show']);
            // Consultar estado de caja activa e historial: necesario para cualquier cajero/vendedor
            Route::get('/cajas', [CajaController::class, 'index']);
            Route::get('/cajas/activa', [CajaController::class, 'getActiva']);
            Route::get('/cajas/{caja}/resumen', [CajaController::class, 'resumen']);
            Route::get('/cajas/{caja}/pdf', [CajaController::class, 'descargarPdf'])
                ->middleware('throttle:10,1'); // BAJO-3D: Dompdf es CPU intensivo; 10 PDFs/min por usuario


            // Devoluciones
            Route::get('/devoluciones', [DevolucionController::class, 'index']);
            Route::get('/devoluciones/{devolucion}', [DevolucionController::class, 'show']);
        });

        Route::middleware('check_permission:Ventas,puede_crear')->group(function () {
            Route::post('/ventas', [VentaController::class, 'store'])
                ->middleware('throttle:30,1');
            Route::post('/clientes', [ClienteController::class, 'store']);
            Route::post('/metodos-pago', [MetodoPagoController::class, 'store']);
            // Abrir caja y movimientos de efectivo
            Route::post('/cajas/abrir', [CajaController::class, 'abrir'])
                ->middleware('throttle:10,1');
            Route::post('/cajas/movimientos', [CajaController::class, 'registrarMovimiento'])
                ->middleware('throttle:30,1');
        });

        Route::middleware('check_permission:Ventas,puede_editar')->group(function () {
            Route::put('/clientes/{id}', [ClienteController::class, 'update']);
            Route::put('/metodos-pago/{metodo_pago}', [MetodoPagoController::class, 'update']);
            Route::patch('/clientes/{id}/activar', [ClienteController::class, 'activar']);
            Route::patch('/metodos-pago/{metodo_pago}/activar', [MetodoPagoController::class, 'activar']);
            // Cerrar caja: disponible para cualquier usuario con permiso de editar ventas
            Route::post('/cajas/cerrar', [CajaController::class, 'cerrar'])
                ->middleware('throttle:10,1');
        });

        Route::middleware('check_permission:Ventas,puede_eliminar')->group(function () {
            Route::delete('/clientes/{id}', [ClienteController::class, 'destroy']);
            Route::delete('/metodos-pago/{metodo_pago}', [MetodoPagoController::class, 'destroy']);
        });

        // Revertir Venta — permiso propio en vez de solo esAdministrador() hardcodeado
        Route::middleware('check_permission:Ventas,puede_revertir')->group(function () {
            Route::post('/ventas/{venta}/revert', [VentaController::class, 'revert'])
                ->middleware('throttle:ventas-revert'); // 10/min — operación administrativa sensible
            Route::delete('/ventas/{venta}', [VentaController::class, 'destroy'])
                ->middleware('throttle:ventas-revert');
            Route::post('/ventas/{venta}/devolucion', [DevolucionController::class, 'store'])
                ->middleware('throttle:ventas-revert');
        });
        // Módulo Alquileres
        Route::middleware('check_permission:Alquileres,puede_ver')->group(function () {
            Route::get('/alquileres', [AlquilerController::class, 'index']);
            Route::get('/alquileres/{alquiler}', [AlquilerController::class, 'show']);
            Route::get('/alquileres/{alquiler}/boleta', [AlquilerController::class, 'imprimirBoleta']);
        });
        Route::middleware('check_permission:Alquileres,puede_crear')->group(function () {
            Route::post('/alquileres', [AlquilerController::class, 'store'])
                ->middleware('throttle:30,1');
        });
        Route::middleware('check_permission:Alquileres,puede_editar')->group(function () {
            Route::post('/alquileres/{alquiler}/devolucion', [AlquilerController::class, 'registrarDevolucion'])
                ->middleware('throttle:30,1');
            Route::post('/alquileres/{alquiler}/devolver', [AlquilerController::class, 'registrarDevolucion'])
                ->middleware('throttle:30,1');
            Route::post('/alquileres/{alquiler}/multa', [AlquilerController::class, 'aplicarMulta'])
                ->middleware('throttle:30,1');
        });



        // Módulo Finanzas
        Route::middleware('check_permission:Finanzas,puede_ver')->group(function () {
            Route::get('/finanzas/movimientos', [FinanzasController::class, 'index']);
            Route::get('/finanzas/balance', [FinanzasController::class, 'getBalance']);
            Route::get('/categorias-financieras', [CategoriaFinancieroController::class, 'index']);
            Route::get('/categorias-financieras/{categoria_financiera}', [CategoriaFinancieroController::class, 'show']);
        });
        Route::middleware('check_permission:Finanzas,puede_crear')->group(function () {
            Route::post('/finanzas/movimientos', [FinanzasController::class, 'store']);
            Route::post('/categorias-financieras', [CategoriaFinancieroController::class, 'store']);
        });
        Route::middleware('check_permission:Finanzas,puede_editar')->group(function () {
            Route::put('/categorias-financieras/{categoria_financiera}', [CategoriaFinancieroController::class, 'update']);
        });
        Route::middleware('check_permission:Finanzas,puede_eliminar')->group(function () {
            Route::delete('/categorias-financieras/{categoria_financiera}', [CategoriaFinancieroController::class, 'destroy']);
        });

        // Módulo Dashboard y Resumen General (accesible para todo el personal autenticado del panel)
        Route::get('/reportes/dashboard', [ReporteController::class, 'getDashboardEjecutivo']);
        Route::get('/reportes/resumen-general', [ReporteController::class, 'getResumenGeneral']);
        Route::get('/reportes/tendencias', [ReporteController::class, 'getReporteTendencias']);

        // Módulo Reportes Especializados y Finanzas
        Route::middleware('check_permission:Finanzas,puede_ver')->group(function () {
            Route::get('/reportes/libro-caja', [ReporteController::class, 'getLibroCaja']);
            Route::get('/reportes/resumen-financiero', [ReporteController::class, 'getResumenFinanciero']);
            Route::get('/reportes/desempeno-ventas', [ReporteController::class, 'getDesempenoVentas']);
            Route::get('/reportes/ventas', [ReporteController::class, 'getReporteVentas']);
            Route::get('/reportes/categorias', [ReporteController::class, 'getReporteCategorias']);
            Route::get('/reportes/productos', [ReporteController::class, 'getReporteProductos']);
            Route::get('/reportes/inventario', [ReporteController::class, 'getReporteInventario']);
            Route::get('/reportes/clientes', [ReporteController::class, 'getReporteClientes']);
            Route::get('/reportes/alquileres', [ReporteController::class, 'getReporteAlquileres']);
            Route::get('/reportes/financiero', [ReporteController::class, 'getReporteFinanciero']);
            Route::get('/reportes/caja', [ReporteController::class, 'getReporteCaja']);
            Route::get('/reportes/usuarios', [ReporteController::class, 'getReporteUsuarios']);
            Route::get('/reportes/rentabilidad', [ReporteController::class, 'getReporteRentabilidad']);
            Route::get('/reportes/auditoria', [ReporteController::class, 'getReporteAuditoria']);
        });

        // Módulo Usuarios (Administración)
        Route::middleware('check_permission:Usuarios,puede_ver')->group(function () {
            Route::get('/usuarios', [UsuarioController::class, 'index']);
            Route::get('/usuarios/{usuario}', [UsuarioController::class, 'show']);
        });
        Route::middleware('check_permission:Usuarios,puede_crear')->group(function () {
            Route::post('/usuarios', [UsuarioController::class, 'store'])
                ->middleware('throttle:20,1'); // Mitiga N11 (checkdnsrr bloqueante)
        });
        Route::middleware('check_permission:Usuarios,puede_editar')->group(function () {
            Route::put('/usuarios/{usuario}', [UsuarioController::class, 'update']);
            Route::patch('/usuarios/{usuario}/activar', [UsuarioController::class, 'activar']);
            Route::post('/usuarios/{usuario}/reset-password', [UsuarioController::class, 'resetPassword'])
                ->middleware('throttle:10,1');
            Route::post('/usuarios/{usuario}/unlock', [UsuarioController::class, 'unlock']);
            Route::post('/usuarios/{usuario}/activar-manual', [UsuarioController::class, 'activarManualmente']);
        });
        Route::middleware('check_permission:Usuarios,puede_eliminar')->group(function () {
            Route::delete('/usuarios/{usuario}', [UsuarioController::class, 'destroy']);
        });

        // Roles y Permisos
        Route::middleware('check_permission:RolesPermisos,puede_ver')->group(function () {
            Route::get('/roles', [RolPermisoController::class, 'getRoles']);
            Route::get('/roles/{rol}', [RolPermisoController::class, 'show']);
        });
        Route::middleware('check_permission:RolesPermisos,puede_editar')->group(function () {
            Route::post('/roles', [RolPermisoController::class, 'storeRol']);
            Route::put('/roles/{rol}/permisos', [RolPermisoController::class, 'updatePermisos']);
        });
        Route::middleware('check_permission:RolesPermisos,puede_eliminar')->group(function () {
            Route::delete('/roles/{rol}', [RolPermisoController::class, 'destroy']);
        });

        // Notificaciones del Sistema (Disponibles para todo usuario del panel)
        Route::get('/notificaciones', [NotificacionController::class, 'index']);
        Route::post('/notificaciones', [NotificacionController::class, 'store']);
        Route::put('/notificaciones/marcar-todas-leidas', [NotificacionController::class, 'marcarTodasLeidas']);
        Route::put('/notificaciones/{id}/leida', [NotificacionController::class, 'marcarLeida']);
        Route::delete('/notificaciones/{id}', [NotificacionController::class, 'destroy']);

        // Módulos, Configuración y Auditorías
        Route::middleware('check_permission:Configuracion,puede_ver')->group(function () {
            Route::get('/modulos', [ModuloController::class, 'index']);
            Route::get('/auditorias', [AuditoriaController::class, 'index']);
            Route::get('/auditorias-seguridad', [AuditoriaController::class, 'indexSeguridad']);
            Route::get('/auditorias/{id}', [AuditoriaController::class, 'show']);
            Route::get('/configuraciones', [ConfiguracionController::class, 'index']);
            Route::get('/respaldo/exportar', [\App\Http\Controllers\Admin\BackupController::class, 'exportar']);
            Route::get('/respaldo/descargar/{filename}', [\App\Http\Controllers\Admin\BackupController::class, 'descargar'])->name('backup.descargar');

            // Visual Content Management (Hero & Colecciones)
            Route::get('/hero', [HeroSlideController::class, 'index']);
            Route::get('/colecciones', [ColeccionController::class, 'index']);
        });
        Route::middleware('check_permission:Configuracion,puede_editar')->group(function () {
            Route::put('/configuraciones/{clave}', [ConfiguracionController::class, 'update'])
                ->middleware('throttle:60,1');
            Route::post('/respaldo/importar', [\App\Http\Controllers\Admin\BackupController::class, 'importar']);

            // Visual Content Management (Hero & Colecciones) CRUD
            Route::post('/hero', [HeroSlideController::class, 'store']);
            Route::post('/hero/{id}', [HeroSlideController::class, 'update']);
            Route::put('/hero/{id}', [HeroSlideController::class, 'update']);
            Route::delete('/hero/{id}', [HeroSlideController::class, 'destroy']);

            Route::post('/colecciones', [ColeccionController::class, 'store']);
            Route::post('/colecciones/{id}', [ColeccionController::class, 'update']);
            Route::put('/colecciones/{id}', [ColeccionController::class, 'update']);
            Route::patch('/colecciones/reordenar', [ColeccionController::class, 'reordenar']);
            Route::patch('/colecciones/{id}/orden', [ColeccionController::class, 'reordenar']);
            Route::delete('/colecciones/{id}', [ColeccionController::class, 'destroy']);
        });

        // ═══════════════════════════════════════════════════════════════════════
        // HARDWARE & IMPRESORAS — Detección de dispositivos Windows en tiempo real
        // ═══════════════════════════════════════════════════════════════════════
        Route::get('/hardware/printers', [HardwareController::class, 'getPrinters']);
        Route::get('/hardware/config', [HardwareController::class, 'getConfig']);
        Route::post('/hardware/config', [HardwareController::class, 'saveConfig']);
        Route::post('/hardware/set-default-printer', [HardwareController::class, 'setAsDefaultPrinter']);
        Route::post('/hardware/prepare-print', [HardwareController::class, 'preparePrint']);
        Route::post('/hardware/clear-print-queue', [HardwareController::class, 'clearPrintQueue']);
        Route::post('/hardware/qz-sign', [HardwareController::class, 'signQz']);
        Route::get('/hardware/qz-cert', [HardwareController::class, 'getQzCert']);

        // ═══════════════════════════════════════════════════════════════════════
        // MÓDULO REPORTES v2 — Controladores por módulo (no tocar legacy arriba)
        // ═══════════════════════════════════════════════════════════════════════
        Route::prefix('reportes/v2')
            ->middleware('check_permission:Finanzas,puede_ver')
            ->group(function () {

            // ⓪ Reporte de Resumen
            Route::get('/resumen', [\App\Http\Controllers\Admin\Reportes\ReporteResumenController::class, 'index']);

            // ① Reporte de Ventas
            Route::get('/ventas', [ReporteVentasController::class, 'index']);

            // ② Reporte de Alquileres
            Route::get('/alquileres', [ReporteAlquileresController::class, 'index']);

            // ③ Reporte Financiero / P&L
            Route::get('/financiero', [ReporteFinancieroController::class, 'index']);

            // ④ Reporte de Productos (General)
            Route::get('/productos', [ReporteProductosController::class, 'index']);
        });
    });
});
