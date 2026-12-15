<?php

namespace App\Console\Commands;

use App\Services\Auth\DispositivoConfiableService;
use Illuminate\Console\Command;

class LimpiarDispositivosExpiradosCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'dispositivos:limpiar-expirados {--days=180 : Días de inactividad para purga de registros}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Elimina registros antiguos de dispositivos de confianza revocados o inactivos';

    public function handle(DispositivoConfiableService $service): int
    {
        $days = (int) $this->option('days');
        $eliminados = $service->limpiarExpirados($days);

        $this->info("Se eliminaron {$eliminados} registros de dispositivos de confianza expirados/revocados.");

        return self::SUCCESS;
    }
}
