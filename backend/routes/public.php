<?php

use App\Http\Controllers\Public\CatalogoController;
use App\Http\Controllers\Public\ContenidoWebController;
use Illuminate\Support\Facades\Route;

// Public Catalog & Content Routes (No Auth required)
Route::middleware(['force_json', 'throttle:120,1', 'public_cache'])->group(function () {
    Route::get('/catalogo', [CatalogoController::class, 'index']);
    Route::get('/catalogo/{id}', [CatalogoController::class, 'show']);
    Route::get('/catalogo/{id}/relacionados', [CatalogoController::class, 'relacionados']);
    Route::get('/categorias', [CatalogoController::class, 'categorias']);
    Route::get('/configuracion', [CatalogoController::class, 'configuracion']);
    Route::get('/novedades', [CatalogoController::class, 'novedades']);

    // Contenido dinámico del sitio público (Hero & Colecciones)
    Route::get('/hero', [ContenidoWebController::class, 'getHeroSlides']);
    Route::get('/colecciones', [ContenidoWebController::class, 'getColecciones']);
});
