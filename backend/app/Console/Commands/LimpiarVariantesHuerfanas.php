<?php

namespace App\Console\Commands;

use App\Enums\TipoManejoProducto;
use App\Models\Producto;
use App\Models\VarianteProducto;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class LimpiarVariantesHuerfanas extends Command
{
    protected $signature = 'variantes:limpiar-huerfanas {--dry-run : Solo reporta, no elimina nada}';

    protected $description = 'Elimina variantes de variantes_producto que quedaron huerfanas en productos tipo pieza_unica (residuo de cambios de tipo_manejo previos a la validacion actual)';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');

        $this->info($dryRun ? 'MODO DRY-RUN: no se eliminara nada, solo se reporta.' : 'MODO EJECUCION: se eliminaran variantes huerfanas sin historial.');
        $this->newLine();

        $productos = Producto::where('tipo_manejo', TipoManejoProducto::PIEZA_UNICA)->get();

        $totalProductosAfectados = 0;
        $totalEliminadas = 0;
        $totalBloqueadas = 0;

        foreach ($productos as $producto) {
            $variantes = VarianteProducto::where('id_producto', $producto->id_producto)->get();

            if ($variantes->isEmpty()) {
                continue;
            }

            $totalProductosAfectados++;
            $this->line("Producto #{$producto->id_producto} \"{$producto->nombre_p}\": {$variantes->count()} variante(s) huerfana(s)");

            foreach ($variantes as $variante) {
                $ventas = DB::table('detalle_venta')->where('id_variante', $variante->id_variante)->count();
                $compras = DB::table('detalle_compras')->where('id_variante', $variante->id_variante)->count();

                if ($ventas > 0 || $compras > 0) {
                    $totalBloqueadas++;
                    $this->warn("  - variante #{$variante->id_variante}: TIENE HISTORIAL (ventas={$ventas}, compras={$compras}) -> NO se elimina, requiere revision manual");
                    continue;
                }

                if ($dryRun) {
                    $this->line("  - variante #{$variante->id_variante}: se eliminaria (stock_actual={$variante->stock_actual}, activo=" . ($variante->activo ? 'si' : 'no') . ")");
                } else {
                    $variante->delete();
                    $this->info("  - variante #{$variante->id_variante}: ELIMINADA");
                }

                $totalEliminadas++;
            }
        }

        $this->newLine();
        $this->info("Productos pieza_unica afectados: {$totalProductosAfectados}");
        $this->info(($dryRun ? 'Se eliminarian' : 'Eliminadas') . ": {$totalEliminadas}");

        if ($totalBloqueadas > 0) {
            $this->warn("Bloqueadas por tener historial de ventas/compras: {$totalBloqueadas} (revisar manualmente, no se tocaron)");
        }

        if ($totalProductosAfectados === 0) {
            $this->info('No se encontraron productos pieza_unica con variantes huerfanas.');
        }

        return self::SUCCESS;
    }
}
