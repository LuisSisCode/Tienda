<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\FinanzasException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finanzas\GetBalanceRequest;
use App\Http\Requests\Finanzas\IndexMovimientoRequest;
use App\Http\Requests\Finanzas\StoreMovimientoRequest;
use App\Http\Resources\MovimientoFinancieroResource;
use App\Models\MovimientoFinanciero;
use App\Enums\TipoMovimientoFin;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use App\Services\FinanzasService;

class FinanzasController extends Controller
{
    public function __construct(
        private readonly FinanzasService $finanzasService,
    ) {}

    public function index(IndexMovimientoRequest $request)
    {
        $filtros = $request->validated();
        $query = MovimientoFinanciero::with(['categoria', 'usuario']);

        if (!empty($filtros['id_movimiento'])) {
            $query->where('id_movimiento', (int) $filtros['id_movimiento']);
        }

        if (!empty($filtros['tipo']) && $filtros['tipo'] !== 'todos') {
            $tipo = strtolower($filtros['tipo']);
            $query->whereHas('categoria', fn ($q) => $q->where('tipo', $tipo));
        }

        $fechaDesde = $filtros['fecha_desde'] ?? $filtros['fecha_inicio'] ?? null;
        $fechaHasta = $filtros['fecha_hasta'] ?? $filtros['fecha_fin'] ?? null;

        if (!empty($filtros['periodo']) && empty($fechaDesde) && empty($fechaHasta)) {
            $now = \Illuminate\Support\Carbon::now();
            switch ($filtros['periodo']) {
                case 'hoy':
                    $fechaDesde = $now->toDateString();
                    $fechaHasta = $now->toDateString();
                    break;
                case 'esta_semana':
                    $fechaDesde = $now->startOfWeek()->toDateString();
                    $fechaHasta = $now->endOfWeek()->toDateString();
                    break;
                case 'este_mes':
                    $fechaDesde = $now->startOfMonth()->toDateString();
                    $fechaHasta = $now->endOfMonth()->toDateString();
                    break;
                case 'este_anio':
                    $fechaDesde = $now->startOfYear()->toDateString();
                    $fechaHasta = $now->endOfYear()->toDateString();
                    break;
            }
        }

        if (!empty($fechaDesde)) {
            $query->where('fecha', '>=', $fechaDesde);
        }
        if (!empty($fechaHasta)) {
            $query->where('fecha', '<=', $fechaHasta . ' 23:59:59');
        }

        if (!empty($filtros['buscar'])) {
            $term = trim($filtros['buscar']);
            $query->where(function ($q) use ($term) {
                $q->where('descripcion', 'ILIKE', "%{$term}%")
                  ->orWhere('numero_comprobante', 'ILIKE', "%{$term}%");
            });
        }

        $sortBy  = $filtros['sort_by'] ?? 'fecha';
        $sortDir = $filtros['sort_dir'] ?? 'desc';
        $perPage = $filtros['per_page'] ?? 15;


        // Si se solicita exportación
        if (!empty($filtros['formato'])) {
            $formato = $filtros['formato'];
            $reporteService = app(\App\Services\Reportes\ReporteMovimientosService::class);
            $user = $request->user();
            $usuarioQueExporta = $user ? (trim(($user->nombre ?? '') . ' ' . ($user->apellido ?? '')) ?: ($user->nombre_completo ?? 'Admin Giana')) : 'Admin Giana';
            
            $data = $reporteService->getExportData($filtros, $usuarioQueExporta);

            // Determinar prefijo de periodo para el nombre de archivo
            $prefijoPeriodo = 'historico';
            if (!empty($filtros['periodo']) && $filtros['periodo'] !== 'personalizado' && $filtros['periodo'] !== 'todo') {
                $prefijoPeriodo = $filtros['periodo'] . '_' . date('Y-m-d');
            } elseif (!empty($filtros['fecha_desde'])) {
                $prefijoPeriodo = 'personalizado_' . $filtros['fecha_desde'] . '_a_' . ($filtros['fecha_hasta'] ?? date('Y-m-d'));
            }

            if ($formato === 'xlsx' || $formato === 'excel') {
                $filename = 'gianna_libro_diario_' . $prefijoPeriodo . '.xlsx';
                $excelService = app(\App\Services\Reportes\ReporteMovimientosExcelService::class);
                return $excelService->export($data, $filename);
            }
        }

        $movimientos = $query->orderBy($sortBy, $sortDir)->paginate($perPage);

        return MovimientoFinancieroResource::collection($movimientos);
    }

    public function store(StoreMovimientoRequest $request): JsonResponse
    {
        try {
            $movimiento = $this->finanzasService->registrarMovimiento($request->validated(), $request->user()->id_usuario);

            return response()->json([
                'success' => true,
                'message' => 'Movimiento financiero registrado con éxito.',
                'data'    => new MovimientoFinancieroResource($movimiento->load(['categoria', 'usuario'])),
            ], 201);
        } catch (FinanzasException $e) {
            Log::warning('Regla de negocio violada al registrar movimiento financiero', ['error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function getBalance(GetBalanceRequest $request): JsonResponse
    {
        $filtros = $request->validated();
        $fechaDesde = $filtros['fecha_desde'] ?? null;
        $fechaHasta = $filtros['fecha_hasta'] ?? null;

        $queryGeneral = MovimientoFinanciero::join('categoria_financiero', 'movimiento_financiero.id_movimiento', '=', 'categoria_financiero.id_movimiento')
            ->select('categoria_financiero.tipo', DB::raw('SUM(movimiento_financiero.monto) as total'));

        if ($fechaDesde) {
            $queryGeneral->where('movimiento_financiero.fecha', '>=', $fechaDesde);
        }
        if ($fechaHasta) {
            $queryGeneral->where('movimiento_financiero.fecha', '<=', $fechaHasta . ' 23:59:59');
        }

        $totals = $queryGeneral->groupBy('categoria_financiero.tipo')->get();

        $ingresos = (float) ($totals->firstWhere('tipo', TipoMovimientoFin::INGRESO->value)?->total ?? 0);
        $egresos  = (float) ($totals->firstWhere('tipo', TipoMovimientoFin::EGRESO->value)?->total ?? 0);
        $balance  = round($ingresos - $egresos, 2);

        $queryCategorias = MovimientoFinanciero::join('categoria_financiero', 'movimiento_financiero.id_movimiento', '=', 'categoria_financiero.id_movimiento')
            ->select(
                'categoria_financiero.id_movimiento',
                'categoria_financiero.nombre',
                'categoria_financiero.tipo',
                DB::raw('SUM(movimiento_financiero.monto) as total'),
                DB::raw('COUNT(movimiento_financiero.id_financiero) as cantidad_transacciones')
            );

        if ($fechaDesde) {
            $queryCategorias->where('movimiento_financiero.fecha', '>=', $fechaDesde);
        }
        if ($fechaHasta) {
            $queryCategorias->where('movimiento_financiero.fecha', '<=', $fechaHasta . ' 23:59:59');
        }

        $detallesCategorias = $queryCategorias
            ->groupBy('categoria_financiero.id_movimiento', 'categoria_financiero.nombre', 'categoria_financiero.tipo')
            ->orderBy('total', 'desc')
            ->get()
            ->map(fn ($item) => [
                'id_categoria'  => $item->id_movimiento,
                'nombre'        => $item->nombre,
                'tipo'          => $item->tipo,
                'total'         => (float) $item->total,
                'transacciones' => (int) $item->cantidad_transacciones,
            ]);

        return response()->json([
            'success' => true,
            'data' => [
                'ingresos_totales' => $ingresos,
                'egresos_totales'  => $egresos,
                'balance_neto'     => $balance,
                'periodo' => [
                    'desde' => $fechaDesde ?: 'Inicio',
                    'hasta' => $fechaHasta ?: 'Hoy',
                ],
                'por_categoria' => $detallesCategorias,
            ],
        ]);
    }
}