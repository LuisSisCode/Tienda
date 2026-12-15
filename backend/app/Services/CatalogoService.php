<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class CatalogoService
{
    /**
     * Refresca la vista materializada mv_catalogo_web de forma concurrente con Mutex.
     *
     * Si ya existe otro proceso ejecutando el refresco, se descarta la ejecución duplicada.
     * Nunca se ejecuta un refresco estándar no concurrente para evitar bloqueos ACCESS EXCLUSIVE.
     *
     * @return bool True si se ejecutó el refresco, False si se omitió por concurrencia.
     * @throws \Throwable Si ocurre un error en la ejecución SQL de PostgreSQL.
     */
    public function refreshCatalogoConcurrently(): bool
    {
        if (DB::transactionLevel() > 0) {
            Log::info('Refresco de mv_catalogo_web postergado: transacción de BD activa.');
            return false;
        }

        $lock = Cache::lock('mv_catalogo_web:lock', 60);

        if (!$lock->get()) {
            Log::info('Refresco de mv_catalogo_web omitido: ya existe otro proceso ejecutándolo en paralelo.');
            return false;
        }

        try {
            DB::statement('REFRESH MATERIALIZED VIEW CONCURRENTLY mv_catalogo_web');
            Log::info('Vista materializada mv_catalogo_web refrescada concurrentemente con éxito.');
            return true;
        } catch (\Throwable $e) {
            Log::error('Error crítico al refrescar la vista materializada mv_catalogo_web: ' . $e->getMessage(), [
                'exception' => $e
            ]);
            throw $e;
        } finally {
            $lock->release();
        }
    }

    /**
     * Encola el refresco de la vista materializada e invalidación para ejecutarse
     * DESPUÉS de que la respuesta HTTP ha sido enviada al cliente (afterResponse).
     *
     * Incluye debounce en memoria durante la petición: si se disparan múltiples eventos
     * en el mismo ciclo HTTP (ej. subir varias fotos), solo se ejecuta un único refresco.
     */
    public static function triggerDeferredRefresh(): void
    {
        Cache::forever('mv_catalogo:dirty', true);

        static $dispatched = false;
        if ($dispatched) {
            return;
        }
        $dispatched = true;

        DB::afterCommit(function () {
            dispatch(function () {
                $catalogoService = app(CatalogoService::class);
                $nextRevalidateService = app(NextRevalidateService::class);

                try {
                    $refrescado = $catalogoService->refreshCatalogoConcurrently();

                    if ($refrescado) {
                        $version = (int) Cache::get('publico:version', 1);
                        Cache::forever('publico:version', $version + 1);

                        Cache::forget('mv_catalogo:dirty');

                        $nextRevalidateService->revalidate(['catalogo', 'productos', 'categorias', 'novedades']);
                        Log::info('[AfterResponse] Vista mv_catalogo_web refrescada y Next.js revalidado con éxito tras respuesta HTTP.');
                    }
                } catch (\Throwable $e) {
                    Log::error('[AfterResponse] Error en refresco post-respuesta: ' . $e->getMessage(), [
                        'exception' => $e
                    ]);
                    // No se limpia mv_catalogo:dirty para que el scheduler lo procese como red de seguridad
                }
            })->afterResponse();
        });
    }
}
