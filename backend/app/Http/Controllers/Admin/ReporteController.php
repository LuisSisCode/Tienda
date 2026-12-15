<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ReporteException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Reporte\IndexReporteRequest;
use App\Http\Resources\LibroCajaResource;
use App\Http\Resources\ResumenFinancieroResource;
use App\Http\Resources\VentaResource;
use App\Models\Producto;
use App\Models\Views\LibroCaja;
use App\Models\Views\ResumenFinancieroMensual;
use App\Services\ReporteService;
use App\Enums\TipoMovimientoFin;
use App\Enums\ClasificacionGasto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;

/**
 * Controlador HTTP para el módulo de Reportes y Dashboards.
 */
class ReporteController extends Controller
{
    public function __construct(
        private readonly ReporteService $reporteService
    ) {}

    // ==========================================
    // --- NUEVOS 15 ENDPOINTS PROFESIONALES ---
    // ==========================================

    /**
     * 1. Dashboard Ejecutivo
     * GET /admin/reportes/dashboard
     */
    public function getDashboardEjecutivo(IndexReporteRequest $request): JsonResponse
    {
        $usuario = $request->user();
        $esAdmin = $usuario ? $usuario->esAdministrador() : false;

        $data = $this->reporteService->obtenerDashboardEjecutivo($request->validated(), $esAdmin);

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 2. Resumen General
     * GET /admin/reportes/resumen-general
     */
    public function getResumenGeneral(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerResumenGeneral($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 3. Reporte de Ventas
     * GET /admin/reportes/ventas
     */
    public function getReporteVentas(IndexReporteRequest $request): AnonymousResourceCollection
    {
        $ventas = $this->reporteService->obtenerReporteVentas($request->validated());

        return VentaResource::collection($ventas);
    }

    /**
     * 4. Reporte por Categorías
     * GET /admin/reportes/categorias
     */
    public function getReporteCategorias(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteCategorias($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 5. Reporte de Productos
     * GET /admin/reportes/productos
     */
    public function getReporteProductos(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteProductos($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 6. Reporte de Inventario
     * GET /admin/reportes/inventario
     */
    public function getReporteInventario(IndexReporteRequest $request): JsonResponse
    {
        $this->authorize('verCostos', Producto::class);

        $data = $this->reporteService->obtenerReporteInventario($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 7. Reporte de Clientes
     * GET /admin/reportes/clientes
     */
    public function getReporteClientes(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteClientes($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 8. Reporte de Alquileres
     * GET /admin/reportes/alquileres
     */
    public function getReporteAlquileres(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteAlquileres($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 9. Reporte Financiero (Ingresos vs Egresos)
     * GET /admin/reportes/financiero
     */
    public function getReporteFinanciero(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteFinanciero($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 10. Reporte de Caja
     * GET /admin/reportes/caja
     */
    public function getReporteCaja(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteCaja($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 11. Reporte por Usuarios
     * GET /admin/reportes/usuarios
     */
    public function getReporteUsuarios(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteUsuarios($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }



    /**
     * 13. Reporte de Rentabilidad
     * GET /admin/reportes/rentabilidad
     */
    public function getReporteRentabilidad(IndexReporteRequest $request): JsonResponse
    {
        $this->authorize('verCostos', Producto::class);

        $data = $this->reporteService->obtenerReporteRentabilidad($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 14. Reporte de Tendencias
     * GET /admin/reportes/tendencias
     */
    public function getReporteTendencias(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteTendencias($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }

    /**
     * 15. Reporte de Auditoría
     * GET /admin/reportes/auditoria
     */
    public function getReporteAuditoria(IndexReporteRequest $request): JsonResponse
    {
        $data = $this->reporteService->obtenerReporteAuditoria($request->validated());

        return response()->json([
            'success' => true,
            'data'    => $data,
        ]);
    }


    // ==========================================
    // --- ENDPOINTS LEGACY (RETROCOMPATIBLES) ---
    // ==========================================

    /**
     * Obtiene el listado del Libro Diario de Caja con filtros y paginación.
     * GET /admin/reportes/libro-caja
     */
    public function getLibroCaja(Request $request): AnonymousResourceCollection
    {
        $query = LibroCaja::query();

        if ($request->filled('fecha_desde')) {
            $query->whereDate('fecha', '>=', $request->fecha_desde);
        }
        if ($request->filled('fecha_hasta')) {
            $query->whereDate('fecha', '<=', $request->fecha_hasta);
        }

        if ($request->filled('tipo')) {
            $tipoEnum = TipoMovimientoFin::tryFrom($request->tipo);
            if ($tipoEnum) {
                $query->where('tipo', $tipoEnum->value);
            }
        }

        if ($request->filled('clasificacion')) {
            $clasificacionEnum = ClasificacionGasto::tryFrom($request->clasificacion);
            if ($clasificacionEnum) {
                $query->where('clasificacion', $clasificacionEnum->value);
            }
        }

        if ($request->filled('buscar')) {
            $term = trim($request->buscar);
            $query->where(function ($q) use ($term) {
                $q->where('descripcion', 'ILIKE', "%{$term}%")
                  ->orWhere('numero_comprobante', 'ILIKE', "%{$term}%")
                  ->orWhere('categoria', 'ILIKE', "%{$term}%");
            });
        }

        $allowedSorts = ['fecha', 'monto'];
        $sortBy  = in_array($request->sort_by, $allowedSorts, true) ? $request->sort_by : 'fecha';
        $sortDir = strtolower($request->sort_dir) === 'asc' ? 'asc' : 'desc';

        $data = $query->orderBy($sortBy, $sortDir)
            ->paginate($request->integer('per_page', 30));

        return LibroCajaResource::collection($data);
    }

    /**
     * Obtiene el balance resumen mensual de utilidades del negocio.
     * GET /admin/reportes/resumen-financiero
     */
    public function getResumenFinanciero(Request $request): AnonymousResourceCollection
    {
        $query = ResumenFinancieroMensual::query();

        if ($request->filled('anio') && is_numeric($request->anio)) {
            $query->whereYear('mes', (int) $request->anio);
        }

        $data = $query->orderBy('mes', 'desc')->get();

        return ResumenFinancieroResource::collection($data);
    }

    /**
     * Genera un reporte BI integrado de desempeño de ventas y métricas clave.
     * GET /admin/reportes/desempeno-ventas
     */
    public function getDesempenoVentas(Request $request): JsonResponse
    {
        // Redirige al nuevo servicio de manera integrada
        $filtros = [
            'fecha_desde' => $request->query('fecha_desde'),
            'fecha_hasta' => $request->query('fecha_hasta'),
        ];
        $dashboard = $this->reporteService->obtenerDashboardEjecutivo($filtros);
        $topProductos = $this->reporteService->obtenerReporteProductos(array_merge($filtros, ['per_page' => 5]));

        // Estructura retrocompatible esperada por el cliente
        return response()->json([
            'success' => true,
            'data'    => [
                'resumen' => [
                    'ingresos_totales'   => $dashboard['kpis']['total_ingresos'],
                    'subtotal_acumulado' => $dashboard['kpis']['ingresos_ventas'] + $dashboard['kpis']['ingresos_alquileres'],
                    'descuentos'         => 0.00,
                    'promedio_ticket'    => $dashboard['kpis']['ticket_promedio'],
                    'transacciones'      => $dashboard['kpis']['cantidad_transacciones'],
                    'anulaciones'        => 0,
                ],
                'periodo' => [
                    'desde' => $filtros['fecha_desde'] ?: 'Inicio',
                    'hasta' => $filtros['fecha_hasta'] ?: 'Hoy',
                ],
                'top_productos' => array_slice($topProductos, 0, 5),
                'metodos_pago'  => [],
                'historico'     => $dashboard['grafico_ingresos'],
            ]
        ]);
    }
}
