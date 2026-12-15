<?php

namespace App\Console\Commands;

use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\VarianteProducto;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class MigrateBarcodesToNewFormat extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'inventario:migrar-codigos-barras {--dry-run : Ejecutar sin guardar cambios}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Convierte todos los códigos de barra existentes cambiando el prefijo G por P manteniendo sus dígitos.';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $dryRun = $this->option('dry-run');

        $this->info('Iniciando cambio de prefijo G a P en códigos de barras...');
        if ($dryRun) {
            $this->warn('[MODO DRY-RUN ACTIVADO: No se guardarán cambios en la BD]');
        }

        $totalProductos = 0;
        $totalVariantes = 0;
        $totalPiezas = 0;

        DB::transaction(function () use ($dryRun, &$totalProductos, &$totalVariantes, &$totalPiezas) {
            // 1. Migrar Productos Maestros
            $productos = Producto::whereRaw("codigo_barras ~* '^[GP][0-9]+$'")
                ->orderBy('id_producto', 'asc')
                ->get();
            $this->info("Procesando {$productos->count()} productos maestros...");

            foreach ($productos as $producto) {
                $anterior = $producto->codigo_barras;
                $digits = ltrim(substr($anterior, 1), '0') ?: '0';
                $nuevoCodigo = 'P' . str_pad($digits, 12, '0', STR_PAD_LEFT);

                if ($anterior !== $nuevoCodigo) {
                    if (! $dryRun) {
                        $producto->update(['codigo_barras' => $nuevoCodigo]);
                    }
                    $this->line(" [Producto #{$producto->id_producto}] {$producto->nombre_p}: '{$anterior}' -> '{$nuevoCodigo}'");
                    $totalProductos++;
                }
            }

            // 2. Migrar Variantes de Producto
            $variantes = VarianteProducto::whereRaw("codigo_barra ~* '^[GP][0-9]+$'")
                ->orderBy('id_variante', 'asc')
                ->get();
            $this->info("Procesando {$variantes->count()} variantes de producto...");

            foreach ($variantes as $variante) {
                $anterior = $variante->codigo_barra;
                $digits = ltrim(substr($anterior, 1), '0') ?: '0';
                $nuevoCodigo = 'P' . str_pad($digits, 12, '0', STR_PAD_LEFT);

                if ($anterior !== $nuevoCodigo) {
                    if (! $dryRun) {
                        $variante->update(['codigo_barra' => $nuevoCodigo]);
                    }
                    $this->line(" [Variante #{$variante->id_variante}]: '{$anterior}' -> '{$nuevoCodigo}'");
                    $totalVariantes++;
                }
            }

            // 3. Migrar Piezas Únicas
            $piezas = PiezaUnica::whereRaw("codigo_barra ~* '^[GP][0-9]+$'")
                ->orderBy('id_pieza', 'asc')
                ->get();
            $this->info("Procesando {$piezas->count()} piezas únicas...");

            foreach ($piezas as $pieza) {
                $anterior = $pieza->codigo_barra;
                $digits = ltrim(substr($anterior, 1), '0') ?: '0';
                $nuevoCodigo = 'P' . str_pad($digits, 12, '0', STR_PAD_LEFT);

                if ($anterior !== $nuevoCodigo) {
                    if (! $dryRun) {
                        $pieza->update(['codigo_barra' => $nuevoCodigo]);
                    }
                    $this->line(" [Pieza #{$pieza->id_pieza}]: '{$anterior}' -> '{$nuevoCodigo}'");
                    $totalPiezas++;
                }
            }
        });

        $this->info("\n=== Resumen de Migración de Códigos de Barras ===");
        $this->line("  - Total Productos actualizados a 'P': {$totalProductos}");
        $this->line("  - Total Variantes actualizadas a 'P': {$totalVariantes}");
        $this->line("  - Total Piezas actualizadas a 'P':    {$totalPiezas}");

        return Command::SUCCESS;
    }
}
