<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\Producto;
use App\Models\VarianteProducto;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

class DesactivarProductosAgotados extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'app:desactivar-productos-agotados {--days=90 : Días que debe estar agotado antes de desactivarse}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Desactiva automáticamente los productos con stock variante que llevan más de N días agotados';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $days = (int) $this->option('days');
        $fechaLimite = Carbon::now()->subDays($days);

        $this->info("Iniciando desactivación de productos agotados hace más de {$days} días (límite: {$fechaLimite->toDateTimeString()})...");

        // Obtener productos de tipo stock que están activos
        $productos = Producto::where('tipo_manejo', 'stock')
            ->where('activo', true)
            ->get();

        $contadorDesactivados = 0;

        foreach ($productos as $producto) {
            // Calcular stock actual total del producto
            $stockActual = (int) VarianteProducto::where('id_producto', $producto->id_producto)
                ->where('activo', true)
                ->sum('stock_actual');

            if ($stockActual > 0) {
                continue;
            }

            // Si el stock es 0, buscar la fecha de la última venta
            $fechaUltimaVenta = DB::table('detalle_venta as dv')
                ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
                ->join('variantes_producto as vp', 'vp.id_variante', '=', 'dv.id_variante')
                ->where('vp.id_producto', $producto->id_producto)
                ->where('v.estado', '!=', 'anulada')
                ->max('v.fecha_hora');

            $debeDesactivar = false;

            if ($fechaUltimaVenta) {
                $fechaUltimaVentaCarbon = Carbon::parse($fechaUltimaVenta);
                if ($fechaUltimaVentaCarbon->lessThan($fechaLimite)) {
                    $debeDesactivar = true;
                    $this->line("Producto ID {$producto->id_producto} ('{$producto->nombre_p}'): última venta el {$fechaUltimaVentaCarbon->toDateString()} (hace más de {$days} días).");
                }
            } else {
                // Si nunca se ha vendido, verificar fecha de creación
                if ($producto->creado_en && $producto->creado_en->lessThan($fechaLimite)) {
                    $debeDesactivar = true;
                    $this->line("Producto ID {$producto->id_producto} ('{$producto->nombre_p}'): creado el {$producto->creado_en->toDateString()} sin ventas registradas y con stock 0.");
                }
            }

            if ($debeDesactivar) {
                $producto->update(['activo' => false]);
                $contadorDesactivados++;
            }
        }

        $this->info("Proceso completado: Se desactivaron {$contadorDesactivados} productos agotados.");
    }
}
