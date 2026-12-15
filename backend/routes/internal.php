<?php

use App\Http\Controllers\Internal\ReportesDataController;
use App\Http\Middleware\VerifyInternalServiceKey;
use Illuminate\Support\Facades\Route;

/**
 * Rutas internas de comunicación entre microservicios
 * Protegidas por VerifyInternalServiceKey (Bearer Token / X-Internal-API-Key)
 */
Route::middleware(VerifyInternalServiceKey::class)
    ->prefix('reportes-data')
    ->group(function () {
        Route::get('/ventas', [ReportesDataController::class, 'ventas']);
        Route::get('/alquileres', [ReportesDataController::class, 'alquileres']);
        Route::get('/productos', [ReportesDataController::class, 'productos']);
        Route::get('/financiero', [ReportesDataController::class, 'financiero']);
        Route::get('/general', [ReportesDataController::class, 'general']);
        Route::get('/dashboard', [ReportesDataController::class, 'general']);
    });
