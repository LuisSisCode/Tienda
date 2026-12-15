<?php

namespace App\Observers;

use App\Models\FotoProducto;
use App\Services\CatalogoService;
use App\Services\ProductoService;

class FotoProductoObserver
{
    public function created(FotoProducto $foto): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }

    public function updated(FotoProducto $foto): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }

    public function deleted(FotoProducto $foto): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }
}
