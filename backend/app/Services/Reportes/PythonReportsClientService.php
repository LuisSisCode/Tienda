<?php

namespace App\Services\Reportes;

use App\Http\Controllers\Internal\ReportesDataController;
use GuzzleHttp\Psr7\Stream;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Psr\Http\Message\StreamInterface;
use Symfony\Component\HttpFoundation\Response;

/**
 * PythonReportsClientService
 *
 * Cliente HTTP de alto rendimiento para consumir el microservicio de analítica y reportes
 * en Python (FastAPI + Pandas).
 *
 * Soporta ejecución libre de deadlocks mediante inyección directa de datos en memoria (POST /process)
 * y consultas estándar (GET).
 */
class PythonReportsClientService
{
    protected string $baseUrl;
    protected string $internalApiKey;
    protected int $timeout;

    public function __construct()
    {
        $this->baseUrl = rtrim(config('services.reports.url', 'http://127.0.0.1:8001'), '/');
        $this->internalApiKey = config('services.reports.internal_key', 'american_giana_internal_secret_key_2026');
        $this->timeout = (int) config('services.reports.timeout', 15);
    }

    /**
     * Procesa un reporte delegando el cálculo a Python mediante POST con los datos crudos en memoria.
     * Esto evita que Python tenga que llamar a Laravel por HTTP (eliminando bloqueos en php artisan serve).
     */
    public function process(string $modulo, Request $request, array $filtros): mixed
    {
        $method = match($modulo) {
            'general', 'resumen', 'dashboard' => 'general',
            'ventas' => 'ventas',
            'alquileres' => 'alquileres',
            'productos' => 'productos',
            'financiero' => 'financiero',
            default => $modulo,
        };

        $dataController = app(ReportesDataController::class);
        $rawData = $dataController->{$method}($request)->getData(true);

        $payload = [
            'data'    => $rawData,
            'filtros' => $filtros,
        ];

        return $this->post("/reportes/{$method}/process", $payload);
    }

    /**
     * Exporta un reporte binario (Excel o PDF) inyectando los datos crudos en memoria.
     */
    public function exportProcess(string $modulo, Request $request, array $filtros, string $filename, string $contentType): mixed
    {
        $method = match($modulo) {
            'general', 'resumen', 'dashboard' => 'general',
            'ventas' => 'ventas',
            'alquileres' => 'alquileres',
            'productos' => 'productos',
            'financiero' => 'financiero',
            default => $modulo,
        };

        $dataController = app(ReportesDataController::class);
        $rawData = $dataController->{$method}($request)->getData(true);

        $payload = [
            'data'    => $rawData,
            'filtros' => $filtros,
        ];

        return $this->exportPost("/reportes/{$method}/exportar-process", $payload, $filename, $contentType);
    }

    /**
     * Crea un stream PSR-7 100% en memoria RAM (php://memory).
     * Evita que Guzzle intente escribir en temporales de disco (php://temp) al superar 2MB,
     * previniendo bloqueos de permisos en Windows / local sin afectar producción.
     */
    protected function createMemoryStream(array $payload): StreamInterface
    {
        $resource = fopen('php://memory', 'r+');
        fwrite($resource, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
        rewind($resource);

        return new Stream($resource);
    }

    /**
     * Realiza una consulta POST con payload JSON al microservicio de reportes.
     */
    public function post(string $path, array $payload = []): mixed
    {
        $url = "{$this->baseUrl}/" . ltrim($path, '/');

        try {
            $stream = $this->createMemoryStream($payload);

            $response = Http::withHeaders([
                'X-Internal-API-Key' => $this->internalApiKey,
                'Accept'             => 'application/json',
                'X-Client-Service'   => 'laravel-backend',
            ])
            ->timeout($this->timeout)
            ->withBody($stream, 'application/json')
            ->post($url);

            if ($response->successful()) {
                return $response->json();
            }

            Log::warning("Fallo en microservicio Python [{$path}]: HTTP {$response->status()}", [
                'body' => $response->body(),
            ]);

            return response()->json([
                'success' => false,
                'error'   => 'reports_service_error',
                'message' => 'Error al generar el reporte analítico',
                'detail'  => $response->json() ?? $response->body(),
            ], $response->status() >= 400 && $response->status() < 500 ? $response->status() : Response::HTTP_BAD_GATEWAY);

        } catch (ConnectionException $e) {
            Log::error("Conexión rechazada o timeout con microservicio Python ({$url}): {$e->getMessage()}");
            return response()->json([
                'success' => false,
                'error'   => 'reports_service_unavailable',
                'message' => 'El microservicio de reportes no está disponible temporalmente. Intente nuevamente en unos instantes.',
            ], Response::HTTP_BAD_GATEWAY);
        } catch (\Throwable $e) {
            Log::error("Error inesperado consumiendo microservicio Python: {$e->getMessage()}", ['exception' => $e]);
            return response()->json([
                'success' => false,
                'error'   => 'internal_error',
                'message' => 'Error interno al consultar el servicio de reportes',
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        }
    }

    /**
     * Exporta archivos binarios (Excel o PDF) generados por el microservicio mediante POST.
     */
    public function exportPost(string $path, array $payload = [], string $filename = 'reporte.xlsx', string $contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): mixed
    {
        $url = "{$this->baseUrl}/" . ltrim($path, '/');

        try {
            $stream = $this->createMemoryStream($payload);

            $response = Http::withHeaders([
                'X-Internal-API-Key' => $this->internalApiKey,
                'X-Client-Service'   => 'laravel-backend',
            ])
            ->timeout($this->timeout * 2)
            ->withBody($stream, 'application/json')
            ->post($url);

            if ($response->successful()) {
                return response($response->body(), 200, [
                    'Content-Type'        => $contentType,
                    'Content-Disposition' => "attachment; filename=\"{$filename}\"",
                    'Cache-Control'       => 'no-cache, private',
                ]);
            }

            return response()->json([
                'success' => false,
                'error'   => 'export_failed',
                'message' => 'No se pudo generar el archivo de exportación',
            ], Response::HTTP_BAD_GATEWAY);

        } catch (\Throwable $e) {
            Log::error("Error exportando reporte vía Python ({$url}): {$e->getMessage()}");
            return response()->json([
                'success' => false,
                'error'   => 'reports_service_unavailable',
                'message' => 'El microservicio de exportación no está disponible temporalmente',
            ], Response::HTTP_BAD_GATEWAY);
        }
    }

    /**
     * Realiza una consulta GET clásica al microservicio de reportes (modo fallback).
     */
    public function get(string $path, array $queryParams = []): mixed
    {
        $url = "{$this->baseUrl}/" . ltrim($path, '/');

        try {
            $response = Http::withHeaders([
                'X-Internal-API-Key' => $this->internalApiKey,
                'Accept'             => 'application/json',
                'X-Client-Service'   => 'laravel-backend',
            ])
            ->timeout($this->timeout)
            ->get($url, $queryParams);

            if ($response->successful()) {
                return $response->json();
            }

            Log::warning("Fallo en microservicio Python [{$path}]: HTTP {$response->status()}", [
                'body' => $response->body(),
            ]);

            return response()->json([
                'success' => false,
                'error'   => 'reports_service_error',
                'message' => 'Error al generar el reporte analítico',
                'detail'  => $response->json() ?? $response->body(),
            ], $response->status() >= 400 && $response->status() < 500 ? $response->status() : Response::HTTP_BAD_GATEWAY);

        } catch (ConnectionException $e) {
            Log::error("Conexión rechazada o timeout con microservicio Python ({$url}): {$e->getMessage()}");
            return response()->json([
                'success' => false,
                'error'   => 'reports_service_unavailable',
                'message' => 'El microservicio de reportes no está disponible temporalmente. Intente nuevamente en unos instantes.',
            ], Response::HTTP_BAD_GATEWAY);
        } catch (\Throwable $e) {
            Log::error("Error inesperado consumiendo microservicio Python: {$e->getMessage()}", ['exception' => $e]);
            return response()->json([
                'success' => false,
                'error'   => 'internal_error',
                'message' => 'Error interno al consultar el servicio de reportes',
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        }
    }

    /**
     * Descarga y transmite archivos binarios (Excel o PDF) generados por el microservicio vía GET.
     */
    public function export(string $path, array $queryParams = [], string $filename = 'reporte.xlsx', string $contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): mixed
    {
        $url = "{$this->baseUrl}/" . ltrim($path, '/');

        try {
            $response = Http::withHeaders([
                'X-Internal-API-Key' => $this->internalApiKey,
                'X-Client-Service'   => 'laravel-backend',
            ])
            ->timeout($this->timeout * 2)
            ->get($url, $queryParams);

            if ($response->successful()) {
                return response($response->body(), 200, [
                    'Content-Type'        => $contentType,
                    'Content-Disposition' => "attachment; filename=\"{$filename}\"",
                    'Cache-Control'       => 'no-cache, private',
                ]);
            }

            return response()->json([
                'success' => false,
                'error'   => 'export_failed',
                'message' => 'No se pudo generar el archivo de exportación',
            ], Response::HTTP_BAD_GATEWAY);

        } catch (\Throwable $e) {
            Log::error("Error exportando reporte vía Python ({$url}): {$e->getMessage()}");
            return response()->json([
                'success' => false,
                'error'   => 'reports_service_unavailable',
                'message' => 'El microservicio de exportación no está disponible temporalmente',
            ], Response::HTTP_BAD_GATEWAY);
        }
    }
}
