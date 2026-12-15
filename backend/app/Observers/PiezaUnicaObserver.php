<?php

namespace App\Observers;

use App\Enums\TipoManejoProducto;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Services\CatalogoService;
use App\Services\NotificacionStockService;
use App\Services\ProductoService;

class PiezaUnicaObserver
{
    public function created(PiezaUnica $pieza): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
        $this->evaluarProducto($pieza);
    }

    public function updated(PiezaUnica $pieza): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
        if ($pieza->wasChanged('estado')) {
            $this->evaluarProducto($pieza);
        }
    }

    public function deleted(PiezaUnica $pieza): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
        $this->evaluarProducto($pieza);
    }

    private function evaluarProducto(PiezaUnica $pieza): void
    {
        $producto = $pieza->producto ?: Producto::find($pieza->id_producto);
        if ($producto && $producto->tipo_manejo === TipoManejoProducto::PIEZA_UNICA) {
            NotificacionStockService::evaluarYSincronizarProductoPiezaUnica($producto);
        }
    }
}
