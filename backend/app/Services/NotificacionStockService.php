<?php

namespace App\Services;

use App\Enums\TipoManejoProducto;
use App\Models\Notificacion;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\VarianteProducto;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Log;

class NotificacionStockService
{
    public static int $evaluarYSincronizarCalls = 0;
    public static int $evaluarConsolidacionCalls = 0;

    public static function resetCounters(): void
    {
        self::$evaluarYSincronizarCalls = 0;
        self::$evaluarConsolidacionCalls = 0;
    }

    /**
     * Evalúa y sincroniza las notificaciones persistidas en BD para una variante de producto.
     * Genera alertas si el stock es crítico/agotado y las resuelve automáticamente cuando se repone o desactiva.
     */
    public static function evaluarYSincronizar(VarianteProducto $variante, bool $desdeConsolidacion = false): void
    {
        self::$evaluarYSincronizarCalls++;
        try {
            // Asegurar relaciones necesarias sin N+1
            if (!$variante->relationLoaded('producto')) {
                $variante->loadMissing(['producto', 'tallaRelacion', 'colorRelacion']);
            }

            $producto = $variante->producto;
            if (!$producto) {
                return;
            }

            $idProd = $variante->id_producto;
            $idVar = $variante->id_variante;
            $keyStockOut = "inventario_stock_out_prod_{$idProd}_var_{$idVar}";
            $keyStockLow = "inventario_stock_low_prod_{$idProd}_var_{$idVar}";

            // Si la variante o el producto están inactivos, cerrar alertas activas y salir
            if ($variante->activo === false || $producto->activo === false) {
                self::cerrarAlertaActiva($keyStockOut, 'variante_desactivada');
                self::cerrarAlertaActiva($keyStockLow, 'variante_desactivada');
                return;
            }

            $stockActual = (int) $variante->stock_actual;
            $stockMinimo = (int) ($producto->stock_minimo ?? 2);

            $nombreProd = $producto->nombre_p ?? "Producto #{$idProd}";
            $talla = $variante->tallaRelacion?->valor ?? $variante->talla ?? 'N/A';
            $color = $variante->colorRelacion?->nombre ?? $variante->color ?? 'N/A';
            $codigo = $variante->codigo_barra ?? 'S/C';

            // CASO 1: Stock Agotado (stock_actual === 0)
            if ($stockActual === 0) {
                // Cerrar alerta previa de stock_low si existía
                self::cerrarAlertaActiva($keyStockLow, 'transicion_stock_out');

                // Verificar si ya existe stock_out activo
                $existe = Notificacion::where('descartada', false)
                    ->where('categoria', 'inventario')
                    ->where('tipo', 'stock_out')
                    ->where('meta->entity_key', $keyStockOut)
                    ->exists();

                if (!$existe) {
                    self::crearNotificacion(
                        'stock_out',
                        "Variante Agotada — {$nombreProd}",
                        "La variante (Talla: {$talla}, Color: {$color}, Código: {$codigo}) de \"{$nombreProd}\" se ha agotado completamente (0 unidades disponibles).",
                        $keyStockOut,
                        [
                            'entity_key'      => $keyStockOut,
                            'producto_id'     => $idProd,
                            'producto_nombre' => $nombreProd,
                            'variante_id'     => $idVar,
                            'talla'           => $talla,
                            'color'           => $color,
                            'codigo_barra'    => $codigo,
                            'stock_actual'    => 0,
                            'stock_minimo'    => $stockMinimo,
                        ]
                    );
                }
                return;
            }

            // CASO 2: Stock Crítico / Bajo (0 < stock_actual <= stock_minimo)
            if ($stockActual <= $stockMinimo) {
                // Cerrar alerta previa de stock_out si existía (por reposición parcial)
                self::cerrarAlertaActiva($keyStockOut, 'stock_repuesto_parcial');

                // Verificar si ya existe stock_low activo
                $existe = Notificacion::where('descartada', false)
                    ->where('categoria', 'inventario')
                    ->where('tipo', 'stock_low')
                    ->where('meta->entity_key', $keyStockLow)
                    ->exists();

                if (!$existe) {
                    self::crearNotificacion(
                        'stock_low',
                        "Stock Crítico — {$nombreProd}",
                        "Atención: Quedan solo {$stockActual} unidad(es) disponibles de la variante (Talla: {$talla}, Color: {$color}, Código: {$codigo}) de \"{$nombreProd}\".",
                        $keyStockLow,
                        [
                            'entity_key'      => $keyStockLow,
                            'producto_id'     => $idProd,
                            'producto_nombre' => $nombreProd,
                            'variante_id'     => $idVar,
                            'talla'           => $talla,
                            'color'           => $color,
                            'codigo_barra'    => $codigo,
                            'stock_actual'    => $stockActual,
                            'stock_minimo'    => $stockMinimo,
                        ]
                    );
                }
                return;
            }

            // CASO 3: Stock Normal (stock_actual > stock_minimo) -> Cierre automático de alertas
            self::cerrarAlertaActiva($keyStockOut, 'stock_repuesto', $stockActual);
            self::cerrarAlertaActiva($keyStockLow, 'stock_repuesto', $stockActual);

        } catch (\Throwable $e) {
            Log::warning('Error no bloqueante en NotificacionStockService: ' . $e->getMessage(), [
                'variante_id' => $variante->id_variante ?? null,
            ]);
        }
    }

    /**
     * Evalúa y sincroniza la consolidación a nivel de producto cuando TODAS sus variantes se agotan.
     * Genera una sola notificación consolidada 'inventario_stock_out_prod_{id}_total' y cierra las individuales.
     * Si se repone alguna variante, cierra la consolidada y re-evalúa las individuales restantes.
     */
    public static function evaluarConsolidacionProducto(Producto $producto): void
    {
        self::$evaluarConsolidacionCalls++;
        try {
            $tipo = is_string($producto->tipo_manejo) ? $producto->tipo_manejo : $producto->tipo_manejo?->value;
            if ($tipo !== 'stock') {
                return;
            }

            $idProd = $producto->id_producto;
            $keyTotal = "inventario_stock_out_prod_{$idProd}_total";
            $nombreProd = $producto->nombre_p ?? "Producto #{$idProd}";

            // Si el producto está inactivo, cerrar alerta consolidada si existiera y salir
            if ($producto->activo === false) {
                self::cerrarAlertaActiva($keyTotal, 'producto_desactivado');
                return;
            }

            // Consultar todas las variantes activas de este producto
            $variantesActivas = VarianteProducto::where('id_producto', $idProd)
                ->where('activo', true)
                ->get();

            $totalVariantes = $variantesActivas->count();
            if ($totalVariantes <= 1) {
                return;
            }

            $todasAgotadas = $variantesActivas->every(fn($v) => (int)$v->stock_actual === 0);

            // CASO A: Todas las variantes activas se agotaron completamente (stock_actual === 0)
            if ($todasAgotadas) {
                // 1. Crear o mantener la alerta consolidada de producto
                $existeTotal = Notificacion::where('descartada', false)
                    ->where('categoria', 'inventario')
                    ->where('tipo', 'stock_out')
                    ->where('meta->entity_key', $keyTotal)
                    ->exists();

                if (!$existeTotal) {
                    self::crearNotificacion(
                        'stock_out',
                        "Producto Agotado — {$nombreProd}",
                        "Las {$totalVariantes} variantes de \"{$nombreProd}\" se agotaron completamente (0 unidades disponibles en total).",
                        $keyTotal,
                        [
                            'entity_key'      => $keyTotal,
                            'producto_id'     => $idProd,
                            'producto_nombre' => $nombreProd,
                            'tipo_manejo'     => 'stock',
                            'variantes_total' => $totalVariantes,
                            'stock_total'     => 0,
                        ]
                    );
                }

                // 2. Cerrar cualquier alerta individual activa de variantes de este producto
                $alertasIndividuales = Notificacion::where('descartada', false)
                    ->where('categoria', 'inventario')
                    ->whereIn('tipo', ['stock_out', 'stock_low'])
                    ->where('meta->producto_id', $idProd)
                    ->whereNotNull('meta->variante_id')
                    ->get();

                foreach ($alertasIndividuales as $alerta) {
                    $meta = $alerta->meta ?? [];
                    $meta['motivo_cierre'] = 'consolidado_producto';
                    $meta['fecha_resolucion'] = now()->toISOString();
                    $alerta->update([
                        'descartada' => true,
                        'meta'       => $meta,
                    ]);
                }

                return;
            }

            // CASO B: NO todas están agotadas (al menos una variante activa tiene stock > 0)
            // 1. Si existe alerta consolidada activa, cerrarla
            self::cerrarAlertaActiva($keyTotal, 'producto_parcialmente_repuesto');

            // 2. Re-evaluar individualmente las variantes que siguen en nivel crítico o 0
            $stockMinimo = (int) ($producto->stock_minimo ?? 2);
            foreach ($variantesActivas as $v) {
                if ((int)$v->stock_actual <= $stockMinimo) {
                    self::evaluarYSincronizar($v, true);
                }
            }

        } catch (\Throwable $e) {
            Log::warning('Error no bloqueante en evaluarConsolidacionProducto: ' . $e->getMessage(), [
                'producto_id' => $producto->id_producto ?? null,
            ]);
        }
    }

    /**
     * Evalúa y sincroniza las notificaciones persistidas en BD para un producto de tipo pieza_unica.
     * Genera alerta stock_out cuando no quedan piezas disponibles y la resuelve cuando se repone o devuelve.
     */
    public static function evaluarYSincronizarProductoPiezaUnica(Producto $producto): void
    {
        try {
            $idProd = $producto->id_producto;
            $keyStockOut = "inventario_stock_out_prod_{$idProd}_piezas";
            $nombreProd = $producto->nombre_p ?? "Producto #{$idProd}";

            // Si el producto está inactivo, resolver cualquier alerta activa y salir
            if ($producto->activo === false) {
                self::cerrarAlertaActiva($keyStockOut, 'producto_desactivado');
                return;
            }

            // Contar piezas disponibles directamente desde la base de datos (conteo fresco)
            $disponibles = (int) PiezaUnica::where('id_producto', $idProd)
                ->where('estado', \App\Enums\EstadoPieza::DISPONIBLE)
                ->count();

            // CASO 1: Sin piezas disponibles (stock_out)
            if ($disponibles === 0) {
                $existe = Notificacion::where('descartada', false)
                    ->where('categoria', 'inventario')
                    ->where('tipo', 'stock_out')
                    ->where('meta->entity_key', $keyStockOut)
                    ->exists();

                if (!$existe) {
                    self::crearNotificacion(
                        'stock_out',
                        "Piezas Agotadas — {$nombreProd}",
                        "El producto \"{$nombreProd}\" se ha quedado sin piezas únicas disponibles para venta o alquiler (0 disponibles).",
                        $keyStockOut,
                        [
                            'entity_key'         => $keyStockOut,
                            'producto_id'        => $idProd,
                            'producto_nombre'    => $nombreProd,
                            'tipo_manejo'        => 'pieza_unica',
                            'piezas_disponibles' => 0,
                        ]
                    );
                }
                return;
            }

            // CASO 2: Piezas disponibles > 0 -> Cierre automático de alertas
            self::cerrarAlertaActiva($keyStockOut, 'pieza_repuesta', $disponibles);

        } catch (\Throwable $e) {
            Log::warning('Error no bloqueante en NotificacionStockService (pieza única): ' . $e->getMessage(), [
                'producto_id' => $producto->id_producto ?? null,
            ]);
        }
    }

    /**
     * Inserta una notificación capturando cualquier violación de índice único por concurrencia.
     */
    private static function crearNotificacion(string $tipo, string $titulo, string $mensaje, string $entityKey, array $meta): void
    {
        try {
            $prodId = $meta['producto_id'] ?? null;
            $buscar = $meta['codigo_barra'] ?? $meta['producto_nombre'] ?? '';
            $link = $prodId
                ? "/admin/inventario/gestion?producto_id={$prodId}" . ($buscar ? "&buscar=" . urlencode($buscar) : "")
                : "/admin/inventario/gestion";

            Notificacion::create([
                'tipo'       => $tipo,
                'categoria'  => 'inventario',
                'titulo'     => $titulo,
                'mensaje'    => $mensaje,
                'link'       => $link,
                'meta'       => $meta,
                'usuario_id' => null,
            ]);
        } catch (QueryException $e) {
            // Código 23505: Unique violation en PostgreSQL
            if ($e->getCode() === '23505' || str_contains(strtolower($e->getMessage()), 'unique')) {
                Log::info("Notificación concurrente ya existente para {$entityKey}, omitiendo duplicado.");
                return;
            }
            throw $e;
        }
    }

    /**
     * Resuelve automáticamente una alerta activa cuando el stock cambia o se repone.
     */
    private static function cerrarAlertaActiva(string $entityKey, string $motivo, ?int $nuevoStock = null): void
    {
        $alertas = Notificacion::where('descartada', false)
            ->where('categoria', 'inventario')
            ->where('meta->entity_key', $entityKey)
            ->get();

        foreach ($alertas as $alerta) {
            $meta = $alerta->meta ?? [];
            $meta['motivo_cierre'] = $motivo;
            $meta['fecha_resolucion'] = now()->toISOString();
            if ($nuevoStock !== null) {
                $meta['stock_repuesto_a'] = $nuevoStock;
            }

            $alerta->update([
                'descartada' => true,
                'meta'       => $meta,
            ]);
        }
    }
}
