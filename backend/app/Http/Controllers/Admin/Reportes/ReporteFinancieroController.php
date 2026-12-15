<?php

namespace App\Http\Controllers\Admin\Reportes;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reporte\IndexReporteRequest;
use App\Models\Producto;
use App\Services\Reportes\PythonReportsClientService;
use Symfony\Component\HttpFoundation\Response;

/**
 * ReporteFinancieroController
 *
 * Controlador delgado para el reporte Financiero y P&L.
 * Delega el procesamiento analítico y exportación al microservicio de Python.
 */
class ReporteFinancieroController extends Controller
{
    public function __construct(
        private readonly PythonReportsClientService $reportsClient
    ) {}

    /**
     * GET /admin/reportes/v2/financiero
     */
    public function index(IndexReporteRequest $request): mixed
    {
        $this->authorize('verCostos', Producto::class);

        $filtros = $request->validated();
        $formato = strtolower($request->input('formato', 'json'));

        if ($formato === 'excel' || $formato === 'xlsx' || $formato === 'csv') {
            return $this->reportsClient->exportProcess(
                'financiero',
                $request,
                array_merge($filtros, ['formato' => 'excel']),
                "reporte_financiero_" . date('Ymd_His') . ".xlsx",
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
        }

        if ($formato === 'pdf') {
            return $this->reportsClient->exportProcess(
                'financiero',
                $request,
                array_merge($filtros, ['formato' => 'pdf']),
                "reporte_financiero_" . date('Ymd_His') . ".pdf",
                'application/pdf'
            );
        }

        $result = $this->reportsClient->process('financiero', $request, $filtros);

        if ($result instanceof Response) {
            return $result;
        }

        return response()->json([
            'success' => true,
            'data'    => $result
        ]);
    }
}
