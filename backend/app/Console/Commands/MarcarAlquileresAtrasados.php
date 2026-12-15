<?php

namespace App\Console\Commands;

use App\Models\Alquiler;
use App\Enums\EstadoAlquiler;
use Illuminate\Console\Command;

class MarcarAlquileresAtrasados extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'alquileres:marcar-atrasados';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Marca como atrasados los alquileres activos que han superado su fecha de devolución estimada';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $this->info('Escaneando alquileres atrasados...');

        $actualizados = Alquiler::where('estado', EstadoAlquiler::ACTIVO)
            ->where('fecha_devolucion_estimada', '<', now())
            ->update(['estado' => EstadoAlquiler::ATRASADO]);

        $this->info("Proceso terminado. Se actualizaron {$actualizados} alquileres a atrasados.");
    }
}
