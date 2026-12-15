<?php

namespace App\Observers;

use App\Enums\TipoManejoProducto;
use App\Models\Producto;
use App\Services\CatalogoService;
use App\Services\NotificacionStockService;
use App\Services\ProductoService;
use Illuminate\Support\Facades\DB;

class ProductoObserver
{
    public function created(Producto $producto): void
    {
        DB::afterCommit(function () {
            ProductoService::invalidarCache();
            CatalogoService::triggerDeferredRefresh();
        });
    }

    public function updated(Producto $producto): void
    {
        DB::afterCommit(function () {
            ProductoService::invalidarCache();
            CatalogoService::triggerDeferredRefresh();
        });

        if ($producto->wasChanged('activo')) {
            if ($producto->tipo_manejo === TipoManejoProducto::PIEZA_UNICA) {
                NotificacionStockService::evaluarYSincronizarProductoPiezaUnica($producto);
            } elseif ($producto->tipo_manejo === TipoManejoProducto::STOCK) {
                $producto->loadMissing('variantes');
                foreach ($producto->variantes as $variante) {
                    NotificacionStockService::evaluarYSincronizar($variante);
                }
                NotificacionStockService::evaluarConsolidacionProducto($producto);
            }
        }
    }

    public function deleted(Producto $producto): void
    {
        DB::afterCommit(function () {
            ProductoService::invalidarCache();
            CatalogoService::triggerDeferredRefresh();
        });
    }
}
