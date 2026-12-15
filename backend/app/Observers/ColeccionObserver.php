<?php

namespace App\Observers;

use App\Models\Coleccion;
use App\Services\NextRevalidateService;
use Illuminate\Support\Facades\Cache;

class ColeccionObserver
{
    public function created(Coleccion $coleccion): void
    {
        $this->invalidateContenidoCache();
    }

    public function updated(Coleccion $coleccion): void
    {
        $this->invalidateContenidoCache();
    }

    public function deleted(Coleccion $coleccion): void
    {
        $this->invalidateContenidoCache();
    }

    private function invalidateContenidoCache(): void
    {
        $version = (int) Cache::get('publico:contenido:version', 1);
        Cache::forever('publico:contenido:version', $version + 1);

        app(NextRevalidateService::class)->revalidate(['colecciones', 'inicio', 'home']);
    }
}
