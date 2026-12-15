<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Models\Producto;
use App\Models\FotoProducto;
use App\Models\PiezaUnica;
use App\Enums\EstadoPieza;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

class LimpiarFotosProductosVendidos extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'app:limpiar-fotos-vendidos {--days=30 : Días de retención para las fotos después de la venta}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Elimina de Cloudflare R2 y de la base de datos las fotos de productos de tipo pieza única que han sido vendidos en su totalidad hace más de N días';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $days = (int) $this->option('days');
        $fechaLimite = Carbon::now()->subDays($days);

        $this->info("Iniciando limpieza de fotos de productos únicos vendidos hace más de {$days} días (límite: {$fechaLimite->toDateTimeString()})...");

        // 1. Obtener los productos de tipo pieza_unica
        $productos = Producto::where('tipo_manejo', 'pieza_unica')->get();

        $contadorProductos = 0;
        $contadorFotos = 0;

        foreach ($productos as $producto) {
            $pieces = PiezaUnica::where('id_producto', $producto->id_producto)->get();

            // Si el producto no tiene piezas, no hacemos nada
            if ($pieces->isEmpty()) {
                continue;
            }

            $todosVendidos = true;
            $todosExcedenLimite = true;

            foreach ($pieces as $piece) {
                // El estado debe ser vendida o baja
                if ($piece->estado !== EstadoPieza::VENDIDA && $piece->estado !== EstadoPieza::BAJA) {
                    $todosVendidos = false;
                    break;
                }

                // Si es vendida, verificar fecha de venta
                if ($piece->estado === EstadoPieza::VENDIDA) {
                    $fechaVenta = DB::table('detalle_venta as dv')
                        ->join('ventas as v', 'v.id_venta', '=', 'dv.id_venta')
                        ->where('dv.id_pieza', $piece->id_pieza)
                        ->where('v.estado', '!=', 'anulada')
                        ->max('v.fecha_hora');

                    if ($fechaVenta) {
                        $fechaVentaCarbon = Carbon::parse($fechaVenta);
                        if ($fechaVentaCarbon->greaterThan($fechaLimite)) {
                            $todosExcedenLimite = false;
                            break;
                        }
                    }
                }
            }

            // Si todos las piezas están vendidas/bajas y exceden el tiempo de retención
            if ($todosVendidos && $todosExcedenLimite) {
                // Buscar las fotos de este producto
                $fotos = FotoProducto::where('id_producto', $producto->id_producto)->get();

                if ($fotos->isNotEmpty()) {
                    $this->info("Eliminando fotos del producto ID {$producto->id_producto}: {$producto->nombre_p}");
                    
                    foreach ($fotos as $foto) {
                        // Extraer ruta relativa de R2
                        $parsedPath = ltrim(parse_url($foto->url, PHP_URL_PATH), '/');

                        try {
                            if (Storage::disk('r2')->exists($parsedPath)) {
                                Storage::disk('r2')->delete($parsedPath);
                                $this->line("  - Foto eliminada de R2: {$parsedPath}");
                            } else {
                                $this->line("  - Foto no encontrada en R2 (ignorando): {$parsedPath}");
                            }
                        } catch (\Exception $e) {
                            $this->error("  - Error al eliminar de R2 {$parsedPath}: " . $e->getMessage());
                        }

                        // Eliminar de base de datos
                        $foto->delete();
                        $contadorFotos++;
                    }

                    $contadorProductos++;
                }
            }
        }

        $this->info("Limpieza completada: Se eliminaron {$contadorFotos} fotos de {$contadorProductos} productos.");
    }
}
