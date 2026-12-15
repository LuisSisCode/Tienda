<?php

namespace App\Observers;

use App\Models\CategoriaInventario;
use App\Services\CatalogoService;
use App\Services\CategoriaInventarioService;

class CategoriaInventarioObserver
{
    public function created(CategoriaInventario $categoria): void
    {
        CategoriaInventarioService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }

    public function updated(CategoriaInventario $categoria): void
    {
        CategoriaInventarioService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }

    public function deleted(CategoriaInventario $categoria): void
    {
        CategoriaInventarioService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
    }
}
