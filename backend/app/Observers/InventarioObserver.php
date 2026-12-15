<?php

namespace App\Observers;

use App\Models\Inventario;
use App\Services\CatalogoService;
use App\Services\InventarioService;

class InventarioObserver
{
    public function created(Inventario $inventario): void
    {
        InventarioService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }

    public function updated(Inventario $inventario): void
    {
        InventarioService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }

    public function deleted(Inventario $inventario): void
    {
        InventarioService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }
}
