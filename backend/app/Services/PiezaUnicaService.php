<?php

namespace App\Services;

use App\Enums\EstadoPieza;
use App\Enums\TipoManejoProducto;
use App\Exceptions\PiezaUnicaException;
use App\Models\Color;
use App\Models\PiezaUnica;
use App\Models\Producto;
use App\Models\Talla;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Service Layer para el módulo de Piezas Únicas.
 *
 * Centraliza TODA la lógica de negocio:
 *   - Registro con validaciones de tipo de producto y estado activo
 *   - Actualización parcial con bloqueo de estados gestionados por el sistema
 *   - Eliminación con validaciones de integridad referencial (historial de TX)
 *   - Listado con filtros y paginación
 *   - Generación de etiqueta (delegación a BarcodeService)
 *
 * El controlador SOLO coordina la petición HTTP y delega aquí.
 */
class PiezaUnicaService
{
    /**
     * Estados que el sistema gestiona automáticamente.
     * Un admin NO puede modificar manualmente una pieza en estos estados.
     */
    private const ESTADOS_BLOQUEADOS = [
        EstadoPieza::VENDIDA,
        EstadoPieza::ALQUILADA,
    ];

    /**
     * Estados destino válidos para asignación manual.
     * No se permite forzar 'alquilada' ni 'vendida' manualmente.
     */
    private const ESTADOS_DESTINO_PERMITIDOS_MANUAL = [
        EstadoPieza::DISPONIBLE,
        EstadoPieza::RESERVADA,
        EstadoPieza::EN_MANTENIMIENTO,
        EstadoPieza::BAJA,
    ];

    /**
     * Estados válidos para eliminar una pieza (no implican uso activo).
     */
    private const ESTADOS_ELIMINABLES = [
        EstadoPieza::DISPONIBLE,
        EstadoPieza::EN_MANTENIMIENTO,
        EstadoPieza::BAJA,
    ];

    /**
     * Relaciones para el detalle completo.
     */
    public const RELACIONES_DETALLE = ['producto', 'fotos', 'tallaRelacion', 'colorRelacion'];

    public function __construct(
        private readonly BarcodeService $barcodeService,
    ) {}

    /**
     * Lista piezas únicas con filtros validados y paginación acotada.
     *
     * @param array<string, mixed> $filtros
     */
    public function listar(array $filtros): LengthAwarePaginator
    {
        $query = PiezaUnica::with(['producto', 'tallaRelacion', 'colorRelacion']);

        if (! empty($filtros['id_producto'])) {
            $query->where('id_producto', (int) $filtros['id_producto']);
        }

        if (! empty($filtros['id_talla'])) {
            $query->where('id_talla', (int) $filtros['id_talla']);
        }

        if (! empty($filtros['id_color'])) {
            $query->where('id_color', (int) $filtros['id_color']);
        }

        if (! empty($filtros['estado'])) {
            $estadoEnum = EstadoPieza::tryFrom($filtros['estado']);
            if ($estadoEnum) {
                $query->where('estado', $estadoEnum->value);
            }
        }

        if (! empty($filtros['solo_alquiler'])) {
            $query->where(function ($qa) {
                $qa->where('precio_alquiler', '>', 0)
                   ->orWhereHas('producto', function ($qp) {
                       $qp->where('permite_alquiler', true)
                          ->orWhere('precio_alquiler_base', '>', 0);
                   });
            });
        }

        if (! empty($filtros['buscar'])) {
            $rawTerm = trim($filtros['buscar']);
            $words = array_values(array_filter(preg_split('/\s+/', strtolower($rawTerm))));

            $query->where(function ($q) use ($words, $rawTerm) {
                if (! empty($words)) {
                    $q->where(function ($qw) use ($words) {
                        foreach ($words as $word) {
                            $escapedWord = addcslashes($word, '%_\\');
                            $qw->where(function ($subQ) use ($escapedWord) {
                                $subQ->whereHas('producto', function ($qp) use ($escapedWord) {
                                    $qp->whereRaw('LOWER(nombre_p) LIKE ?', ["%{$escapedWord}%"])
                                       ->orWhereRaw('LOWER(descripcion) LIKE ?', ["%{$escapedWord}%"]);
                                })
                                ->orWhereHas('tallaRelacion', fn ($qt) => $qt->whereRaw('LOWER(valor) LIKE ?', ["%{$escapedWord}%"]))
                                ->orWhereHas('colorRelacion', fn ($qc) => $qc->whereRaw('LOWER(nombre) LIKE ?', ["%{$escapedWord}%"]));
                            });
                        }
                    });
                }

                $codeTerm = strtolower($rawTerm);
                $escapedCode = addcslashes($codeTerm, '%_\\');
                $q->orWhereRaw('LOWER(codigo_barra) LIKE ?', ["%{$escapedCode}%"])
                  ->orWhereRaw('LOWER(notas) LIKE ?', ["%{$escapedCode}%"])
                  ->orWhereHas('producto', function ($qp) use ($escapedCode) {
                      $qp->whereRaw('LOWER(codigo_barras) LIKE ?', ["%{$escapedCode}%"]);
                  })
                  ->orWhereHas('tallaRelacion', fn ($qt) => $qt->whereRaw('LOWER(valor) LIKE ?', ["%{$escapedCode}%"]))
                  ->orWhereHas('colorRelacion', fn ($qc) => $qc->whereRaw('LOWER(nombre) LIKE ?', ["%{$escapedCode}%"]));
            });
        }

        $perPage = max(1, min((int) ($filtros['per_page'] ?? 20), 100));

        return $query
            ->orderBy('estado', 'asc')
            ->orderBy('creado_en', 'desc')
            ->paginate($perPage);
    }

    /**
     * Obtiene una pieza con sus relaciones completas.
     */
    public function obtenerDetalle(PiezaUnica $pieza): PiezaUnica
    {
        return $pieza->loadMissing(self::RELACIONES_DETALLE);
    }

    /**
     * Registra una nueva pieza única con validaciones de dominio.
     *
     * Reglas de negocio verificadas aquí (no en el FormRequest):
     *   1. El producto debe ser de tipo 'pieza_unica'.
     *   2. El producto debe estar activo.
     *
     * @param array<string, mixed> $datos     Datos validados de StorePiezaUnicaRequest
     * @param int                  $idUsuario
     *
     * @throws PiezaUnicaException
     */
    public function registrarPieza(array $datos, int $idUsuario): PiezaUnica
    {
        // Cargar el producto con lockForUpdate dentro de la TX para evitar
        // race conditions entre creación de pieza y cambios de estado del producto.
        return DB::transaction(function () use ($datos, $idUsuario): PiezaUnica {
            $producto = Producto::lockForUpdate()->find($datos['id_producto']);

            if (! $producto) {
                throw new PiezaUnicaException('El producto especificado no existe.');
            }

            if ($producto->tipo_manejo !== TipoManejoProducto::PIEZA_UNICA) {
                throw new PiezaUnicaException(
                    'Solo se pueden registrar piezas únicas para productos de tipo "pieza_unica".'
                );
            }

            if (! $producto->activo) {
                throw new PiezaUnicaException(
                    'No se pueden agregar piezas a un producto inactivo.'
                );
            }

            $idTalla = $datos['id_talla'] ?? null;
            $idColor = $datos['id_color'] ?? null;

            if (! $idTalla && ! empty($datos['talla'])) {
                $tallaModel = Talla::whereRaw('lower(trim(valor)) = ?', [strtolower(trim($datos['talla']))])->first();
                $idTalla = $tallaModel?->id_talla;
            }

            if (! $idColor && ! empty($datos['color'])) {
                $colorModel = Color::whereRaw('lower(trim(nombre)) = ?', [strtolower(trim($datos['color']))])->first();
                $idColor = $colorModel?->id_color;
            }

            $codigoBarra = $datos['codigo_barra'] ?? null;
            if (empty(trim((string) $codigoBarra))) {
                $codigoBarra = BarcodeService::generarCodigoBarrasUnico();
            }

            $pieza = PiezaUnica::create([
                'id_producto'     => $datos['id_producto'],
                'codigo_barra'    => $codigoBarra,
                'id_talla'        => $idTalla,
                'id_color'        => $idColor,
                'estado'          => $datos['estado'] ?? EstadoPieza::DISPONIBLE->value,
                'precio_venta'    => $datos['precio_venta'] ?? null,
                'precio_alquiler' => $datos['precio_alquiler'] ?? null,
                'fecha_ingreso'   => $datos['fecha_ingreso'] ?? now(),
                'notas'           => isset($datos['notas']) ? trim($datos['notas']) : null,
            ]);

            Log::info('Pieza única registrada', [
                'pieza_id'     => $pieza->id_pieza,
                'producto_id'  => $pieza->id_producto,
                'codigo_barra' => $pieza->codigo_barra,
                'estado'       => $pieza->estado?->value,
                'creado_por'   => $idUsuario,
            ]);

            return $pieza->load(['producto', 'tallaRelacion', 'colorRelacion']);
        });
    }

    /**
     * Actualiza parcialmente una pieza única.
     *
     * Regla de negocio: piezas en estados VENDIDA/ALQUILADA son de solo lectura.
     * El estado de estas piezas es gestionado automáticamente por VentaService
     * y AlquilerService — un admin no puede sobrescribirlo manualmente.
     *
     * @param array<string, mixed> $datos
     *
     * @throws PiezaUnicaException
     */
    public function actualizarPieza(PiezaUnica $pieza, array $datos, int $idUsuario): PiezaUnica
    {
        if (in_array($pieza->estado, self::ESTADOS_BLOQUEADOS, true)) {
            throw new PiezaUnicaException(
                "No se puede modificar una pieza en estado \"{$pieza->estado?->value}\". " .
                'Este estado es gestionado automáticamente por el sistema.'
            );
        }

        return DB::transaction(function () use ($pieza, $datos, $idUsuario): PiezaUnica {
            $cambios = [];

            if (array_key_exists('codigo_barra', $datos)) {
                $cambios['codigo_barra'] = trim($datos['codigo_barra']);
            }
            if (array_key_exists('id_talla', $datos)) {
                $cambios['id_talla'] = $datos['id_talla'];
            } elseif (! empty($datos['talla'])) {
                $tallaModel = Talla::whereRaw('lower(trim(valor)) = ?', [strtolower(trim($datos['talla']))])->first();
                if ($tallaModel) {
                    $cambios['id_talla'] = $tallaModel->id_talla;
                }
            }

            if (array_key_exists('id_color', $datos)) {
                $cambios['id_color'] = $datos['id_color'];
            } elseif (! empty($datos['color'])) {
                $colorModel = Color::whereRaw('lower(trim(nombre)) = ?', [strtolower(trim($datos['color']))])->first();
                if ($colorModel) {
                    $cambios['id_color'] = $colorModel->id_color;
                }
            }
            if (array_key_exists('estado', $datos)) {
                $estadoDestino = $datos['estado'] instanceof EstadoPieza
                    ? $datos['estado']
                    : EstadoPieza::tryFrom($datos['estado']);

                if ($estadoDestino && ! in_array($estadoDestino, self::ESTADOS_DESTINO_PERMITIDOS_MANUAL, true)) {
                    throw new PiezaUnicaException(
                        "No se puede asignar manualmente el estado \"{$estadoDestino->value}\". " .
                        'Las transiciones a "alquilada" o "vendida" son gestionadas exclusivamente por los módulos de Alquileres y Ventas.'
                    );
                }

                $cambios['estado'] = $datos['estado'];
            }
            if (array_key_exists('precio_venta', $datos)) {
                $cambios['precio_venta'] = $datos['precio_venta'];
            }
            if (array_key_exists('precio_alquiler', $datos)) {
                $cambios['precio_alquiler'] = $datos['precio_alquiler'];
            }
            if (array_key_exists('fecha_ingreso', $datos)) {
                $cambios['fecha_ingreso'] = $datos['fecha_ingreso'];
            }
            if (array_key_exists('notas', $datos)) {
                $cambios['notas'] = $datos['notas'] !== null ? trim($datos['notas']) : null;
            }

            $pieza->update($cambios);

            Log::info('Pieza única actualizada', [
                'pieza_id'        => $pieza->id_pieza,
                'producto_id'     => $pieza->id_producto,
                'campos_editados' => array_keys($cambios),
                'actualizado_por' => $idUsuario,
            ]);

            return $pieza->fresh()->load(self::RELACIONES_DETALLE);
        });
    }

    /**
     * Elimina una pieza única verificando restricciones de integridad referencial.
     *
     * No se puede eliminar si:
     *   - Tiene historial de ventas o alquileres (integridad).
     *   - Está en estado VENDIDA o ALQUILADA (uso activo).
     *
     * La alternativa recomendada para piezas con historial es cambiar a estado BAJA.
     *
     * @throws PiezaUnicaException
     */
    /**
     * Da de baja lógicamente una pieza única (estado = baja).
     */
    public function eliminarPieza(PiezaUnica $pieza, int $idUsuario): void
    {
        DB::transaction(function () use ($pieza, $idUsuario): void {
            $pieza->update(['estado' => \App\Enums\EstadoPieza::BAJA]);

            Log::info('Pieza única dada de baja lógicamente', [
                'pieza_id'     => $pieza->id_pieza,
                'producto_id'  => $pieza->id_producto,
                'codigo_barra' => $pieza->codigo_barra,
                'dado_baja_por' => $idUsuario,
            ]);
        });
    }

    /**
     * Reactiva lógicamente una pieza única (estado = disponible).
     */
    public function activarPieza(PiezaUnica $pieza, int $idUsuario): void
    {
        DB::transaction(function () use ($pieza, $idUsuario): void {
            $pieza->update(['estado' => \App\Enums\EstadoPieza::DISPONIBLE]);

            Log::info('Pieza única reactivada a disponible', [
                'pieza_id'       => $pieza->id_pieza,
                'producto_id'    => $pieza->id_producto,
                'codigo_barra'   => $pieza->codigo_barra,
                'reactivado_por' => $idUsuario,
            ]);
        });
    }
}
