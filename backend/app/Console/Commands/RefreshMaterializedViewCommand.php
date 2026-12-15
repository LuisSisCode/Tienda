<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Services\CatalogoService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class RefreshMaterializedViewCommand extends Command
{
    /**
     * El nombre y firma del comando en consola.
     *
     * @var string
     */
    protected $signature = 'app:refresh-catalogo-view {--force : Forzar el refresco incluso si no hay cambios pendientes}';

    /**
     * La descripción del comando.
     *
     * @var string
     */
    protected $description = 'Refresca la vista materializada public.mv_catalogo_web del catálogo público si hay cambios pendientes';

    /**
     * Ejecuta el comando de consola.
     */
    public function handle(CatalogoService $catalogoService): int
    {
        if (config('database.default') !== 'pgsql') {
            $this->warn('El refresco de vista materializada solo es aplicable en PostgreSQL.');
            return Command::SUCCESS;
        }

        $isDirty = (bool) Cache::get('mv_catalogo:dirty', false);
        $force = (bool) $this->option('force');

        if (!$isDirty && !$force) {
            Log::info('[Scheduler] Refresco de mv_catalogo_web omitido: sin cambios pendientes en el catálogo.');
            $this->line('Sin cambios pendientes en el catálogo. Refresco omitido.');
            return Command::SUCCESS;
        }

        $motivo = $force ? 'forzado manualmente (--force)' : 'cambios pendientes detectados (mv_catalogo:dirty)';
        Log::info("[Scheduler] Iniciando refresco de mv_catalogo_web: {$motivo}");
        $this->info("Iniciando refresco de vista materializada ({$motivo})...");

        try {
            $refrescado = $catalogoService->refreshCatalogoConcurrently();

            if ($refrescado) {
                // Incrementar la versión de caché ÚNICAMENTE ante éxito
                $version = (int) Cache::get('publico:version', 1);
                Cache::forever('publico:version', $version + 1);

                // Limpiar la bandera de catálogo sucio
                Cache::forget('mv_catalogo:dirty');

                Log::info('[Scheduler] Vista mv_catalogo_web refrescada, publico:version incrementada y bandera mv_catalogo:dirty limpiada.');
                $this->info('Vista materializada public.mv_catalogo_web refrescada y versión de caché incrementada con éxito.');

                // Notificar a Next.js para purgar su Data Cache al instante
                app(\App\Services\NextRevalidateService::class)->revalidate(['catalogo', 'productos', 'categorias', 'novedades']);
            } else {
                Log::info('[Scheduler] Refresco omitido: lock mv_catalogo_web:lock ocupado por otro proceso.');
                $this->warn('Refresco omitido: ya existe otro proceso ejecutando el refresco en paralelo.');
            }

            return Command::SUCCESS;
        } catch (\Throwable $e) {
            Log::error('[Scheduler] Error al refrescar mv_catalogo_web: ' . $e->getMessage(), [
                'exception' => $e
            ]);
            $this->error('Error al refrescar la vista materializada: ' . $e->getMessage());
            // No se limpia la bandera dirty para que reintente en el siguiente ciclo del scheduler
            return Command::FAILURE;
        }
    }
}
