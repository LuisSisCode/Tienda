<?php

namespace App\Http\Controllers\Admin\Reportes;

use App\Http\Controllers\Controller;
use App\Http\Requests\Reporte\IndexReporteRequest;
use App\Services\Reportes\PythonReportsClientService;
use Symfony\Component\HttpFoundation\Response;

/**
 * ReporteAlquileresController
 *
 * Controlador delgado para el reporte de Alquileres.
 * Delega el procesamiento analítico y exportación al microservicio de Python.
 */
class ReporteAlquileresController extends Controller
{
    public function __construct(
        private readonly PythonReportsClientService $reportsClient
    ) {}

    /**
     * GET /admin/reportes/v2/alquileres
     */
    public function index(IndexReporteRequest $request): mixed
    {
        $filtros = $request->validated();
        $formato = strtolower($request->input('formato', 'json'));

        if ($formato === 'excel' || $formato === 'xlsx') {
            return $this->reportsClient->exportProcess(
                'alquileres',
                $request,
                array_merge($filtros, ['formato' => 'excel']),
                "reporte_alquileres_" . date('Ymd_His') . ".xlsx",
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
        }

        if ($formato === 'pdf') {
            return $this->reportsClient->exportProcess(
                'alquileres',
                $request,
                array_merge($filtros, ['formato' => 'pdf']),
                "reporte_alquileres_" . date('Ymd_His') . ".pdf",
                'application/pdf'
            );
        }

        $result = $this->reportsClient->process('alquileres', $request, $filtros);

        if ($result instanceof Response) {
            return $result;
        }

        return response()->json([
            'success' => true,
            'data'    => $result
        ]);
    }
}
