<?php

namespace App\Observers;

use App\Models\Configuracion;
use App\Services\ConfiguracionService;

class ConfiguracionObserver
{
    public function created(Configuracion $configuracion): void
    {
        ConfiguracionService::invalidarCache();
    }

    public function updated(Configuracion $configuracion): void
    {
        ConfiguracionService::invalidarCache();
    }

    public function deleted(Configuracion $configuracion): void
    {
        ConfiguracionService::invalidarCache();
    }
}
