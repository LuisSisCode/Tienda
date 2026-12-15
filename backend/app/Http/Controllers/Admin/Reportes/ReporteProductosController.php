<?php

namespace App\Http\Controllers\Admin\Reportes;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reporte\IndexReporteRequest;
use App\Models\Producto;
use App\Services\Reportes\PythonReportsClientService;
use Symfony\Component\HttpFoundation\Response;

/**
 * ReporteProductosController
 *
 * Controlador delgado para el reporte de Productos / Inventario.
 * Delega el cálculo de rotación, stock y márgenes al microservicio de Python.
 */
class ReporteProductosController extends Controller
{
    public function __construct(
        private readonly PythonReportsClientService $reportsClient
    ) {}

    /**
     * GET /admin/reportes/v2/productos
     */
    public function index(IndexReporteRequest $request): mixed
    {
        $this->authorize('verCostos', Producto::class);

        $filtros = $request->validated();
        $formato = strtolower($request->input('formato', 'json'));

        if ($formato === 'excel' || $formato === 'xlsx') {
            return $this->reportsClient->exportProcess(
                'productos',
                $request,
                array_merge($filtros, ['formato' => 'excel']),
                "reporte_productos_" . date('Ymd_His') . ".xlsx",
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
        }

        if ($formato === 'pdf') {
            return $this->reportsClient->exportProcess(
                'productos',
                $request,
                array_merge($filtros, ['formato' => 'pdf']),
                "reporte_productos_" . date('Ymd_His') . ".pdf",
                'application/pdf'
            );
        }

        $result = $this->reportsClient->process('productos', $request, $filtros);

        if ($result instanceof Response) {
            return $result;
        }

        return response()->json([
            'success' => true,
            'data'    => $result
        ]);
    }
}
