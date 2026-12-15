<?php

namespace App\Observers;

use App\Models\Producto;
use App\Models\VarianteProducto;
use App\Services\CatalogoService;
use App\Services\NotificacionStockService;
use App\Services\ProductoService;

class VarianteProductoObserver
{
    public function created(VarianteProducto $variante): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
        NotificacionStockService::evaluarYSincronizar($variante);

        $producto = $variante->producto ?: Producto::find($variante->id_producto);
        if ($producto) {
            NotificacionStockService::evaluarConsolidacionProducto($producto);
        }
    }

    public function updated(VarianteProducto $variante): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();
        if ($variante->wasChanged(['stock_actual', 'activo'])) {
            NotificacionStockService::evaluarYSincronizar($variante);

            $producto = $variante->producto ?: Producto::find($variante->id_producto);
            if ($producto) {
                NotificacionStockService::evaluarConsolidacionProducto($producto);
            }
        }
    }

    public function deleted(VarianteProducto $variante): void
    {
        ProductoService::invalidarCache();
        CatalogoService::triggerDeferredRefresh();

        $producto = $variante->producto ?: Producto::find($variante->id_producto);
        if ($producto) {
            NotificacionStockService::evaluarConsolidacionProducto($producto);
        }
    }
}
