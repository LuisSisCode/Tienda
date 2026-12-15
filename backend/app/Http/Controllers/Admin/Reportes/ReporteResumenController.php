<?php

namespace App\Http\Controllers\Admin\Reportes;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reporte\IndexReporteRequest;
use App\Services\Reportes\PythonReportsClientService;
use Symfony\Component\HttpFoundation\Response;

/**
 * ReporteResumenController
 *
 * Controlador delgado para el Dashboard / Resumen General Ejecutivo.
 * Delega el procesamiento analítico y exportación al microservicio de Python.
 */
class ReporteResumenController extends Controller
{
    public function __construct(
        private readonly PythonReportsClientService $reportsClient
    ) {}

    /**
     * GET /admin/reportes/v2/resumen
     */
    public function index(IndexReporteRequest $request): mixed
    {
        $filtros = $request->validated();
        $formato = strtolower($request->input('formato', 'json'));

        if ($formato === 'excel' || $formato === 'xlsx' || $formato === 'csv') {
            return $this->reportsClient->exportProcess(
                'general',
                $request,
                array_merge($filtros, ['formato' => 'excel']),
                "reporte_resumen_general_" . date('Ymd_His') . ".xlsx",
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
        }

        if ($formato === 'pdf') {
            return $this->reportsClient->exportProcess(
                'general',
                $request,
                array_merge($filtros, ['formato' => 'pdf']),
                "reporte_resumen_general_" . date('Ymd_His') . ".pdf",
                'application/pdf'
            );
        }

        $result = $this->reportsClient->process('general', $request, $filtros);

        if ($result instanceof Response) {
            return $result;
        }

        return response()->json([
            'success' => true,
            'data'    => $result
        ]);
    }
}
