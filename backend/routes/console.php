<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('app:refresh-catalogo-view')->everyMinute()->withoutOverlapping();
Schedule::command('app:limpiar-fotos-vendidos --days=30')->daily()->withoutOverlapping();
Schedule::command('app:desactivar-productos-agotados --days=90')->daily()->withoutOverlapping();
Schedule::command('sanctum:prune-expired --hours=24')->daily()->withoutOverlapping();
Schedule::command('dispositivos:limpiar-expirados --days=180')->daily()->withoutOverlapping();
Schedule::command('app:backup-database --keep=14')->dailyAt('02:00')->withoutOverlapping();


