<?php

namespace App\Jobs;

use App\Services\CatalogoService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Cache;
use Illuminate\Queue\Middleware\RateLimited;

class RefreshCatalogoWebJob implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    /**
     * Número de segundos que la tarea única debe mantener el bloqueo de unicidad en cola.
     */
    public int $uniqueFor = 60;

    /**
     * Número máximo de intentos antes de fallar.
     */
    public int $tries = 3;

    /**
     * Tiempo máximo en segundos que el job puede tardar en ejecutarse.
     */
    public int $timeout = 120;

    public function __construct()
    {
        // Espera a que cualquier transacción de BD abierta haga commit antes de procesar el job.
        $this->afterCommit = true;
    }

    /**
     * Registrar middleware para dosificar la ejecución del refresco.
     */
    public function middleware(): array
    {
        return [
            new RateLimited('refresh-catalogo'),
        ];
    }

    /**
     * Ejecuta el trabajo en cola.
     */
    public function handle(CatalogoService $catalogoService): void
    {
        $refrescado = $catalogoService->refreshCatalogoConcurrently();

        if ($refrescado) {
            // Incrementar la versión de caché ÚNICAMENTE si el refresco se ejecutó con éxito
            $version = (int) Cache::get('publico:version', 1);
            Cache::forever('publico:version', $version + 1);

            Log::info('Refresco de vista materializada mv_catalogo_web completado y versión de caché incrementada.');
        } else {
            Log::info('Job RefreshCatalogoWebJob finalizado sin incremento de versión (refresco omitido por concurrencia).');
        }
    }

    /**
     * Maneja el fallo definitivo del job.
     */
    public function failed(\Throwable $exception): void
    {
        Log::error('El Job RefreshCatalogoWebJob ha fallado definitivamente tras ' . $this->tries . ' intentos: ' . $exception->getMessage(), [
            'exception' => $exception,
        ]);
    }
}