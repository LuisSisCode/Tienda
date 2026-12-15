<?php

namespace App\Console\Commands;

use App\Services\CatalogoService;
use App\Services\NextRevalidateService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class PublicarCambiosCommand extends Command
{
    /**
     * El nombre y firma del comando en consola.
     *
     * @var string
     */
    protected $signature = 'app:publicar-cambios';

    /**
     * La descripción del comando.
     *
     * @var string
     */
    protected $description = 'Fuerza el refresco de la vista materializada y purga la caché de Next.js al instante (0s de espera)';

    /**
     * Ejecuta el comando de consola.
     */
    public function handle(CatalogoService $catalogoService, NextRevalidateService $nextRevalidateService): int
    {
        $this->info('=====================================================');
        $this->info('🚀 INICIANDO PUBLICACIÓN INSTANTÁNEA AL SITIO WEB');
        $this->info('=====================================================');

        // 1. Refrescar vista materializada en PostgreSQL
        $this->line('1/3 Refrescando vista materializada public.mv_catalogo_web...');
        try {
            $refrescado = $catalogoService->refreshCatalogoConcurrently();

            if ($refrescado) {
                // Incrementar versión del catálogo
                $version = (int) Cache::get('publico:version', 1);
                Cache::forever('publico:version', $version + 1);

                Cache::forget('mv_catalogo:dirty');
                $this->info('    ✔ Vista materializada refrescada y versión del catálogo incrementada.');
            } else {
                $this->warn('    ⚠ Refresco omitido: lock mv_catalogo_web:lock ocupado.');
            }
        } catch (\Throwable $e) {
            $this->error('    ✖ Error al refrescar vista: ' . $e->getMessage());
            Log::error('[PublicarCambios] Error en refresco: ' . $e->getMessage(), ['exception' => $e]);
            return Command::FAILURE;
        }

        // 2. Incrementar versión de configuración
        $this->line('2/3 Incrementando versión de configuración pública...');
        if (Cache::get('publico:config:version') === null) {
            Cache::forever('publico:config:version', 1);
        } else {
            Cache::increment('publico:config:version');
        }
        $this->info('    ✔ Versión de configuración actualizada.');

        // 3. Notificar a Next.js ISR on-demand
        $this->line('3/3 Purgando Data Cache en Next.js App Router (/api/revalidate)...');
        $tags = ['catalogo', 'productos', 'categorias', 'configuracion', 'novedades'];
        $notificado = $nextRevalidateService->revalidate($tags);

        if ($notificado) {
            $this->info('    ✔ Next.js confirmó la purga de tags [' . implode(', ', $tags) . '].');
        } else {
            $this->warn('    ⚠ No se pudo conectar con Next.js (se aplicará el respaldo automático de 300s).');
        }

        $this->info('=====================================================');
        $this->info('✨ PUBLICACIÓN COMPLETADA: El sitio web ya cuenta con los datos más recientes.');
        $this->info('=====================================================');

        return Command::SUCCESS;
    }
}
