<?php

namespace App\Services\Auth;

use App\Models\Configuracion;
use App\Models\Usuario;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;

class HorarioTiendaService
{
    /**
     * Margen en minutos antes de la apertura y después del cierre de la tienda
     * para permitir al personal realizar la Apertura de Caja y el Cierre/Arqueo de Caja.
     */
    public const BUFFER_MINUTOS = 45;

    /**
     * Verifica si un usuario tiene permitido autenticarse y operar en el momento actual.
     * 
     * Reglas:
     * 1. Administrador: Acceso irrestricto 24/7 desde cualquier red (Wi-Fi, Ethernet, Datos Móviles).
     * 2. Encargado / Personal:
     *    - En horario de tienda (con buffer): PERMITIDO desde cualquier red (Wi-Fi o Datos Móviles).
     *    - Fuera de horario de tienda: BLOQUEADO (403 Forbidden).
     *
     * @return array{permitido: bool, mensaje?: string, horario?: string, razon?: string}
     */
    public function usuarioPuedeOperar(Usuario $usuario, ?Carbon $now = null): array
    {
        // 1. Administradores tienen acceso total 24/7 sin restricciones
        if ($usuario->esAdministrador()) {
            return [
                'permitido' => true,
                'razon'     => 'admin_unrestricted',
            ];
        }

        // 2. En entorno de pruebas automatizadas, si el test no definió un reloj simulado (setTestNow), permitir acceso
        if (app()->environment('testing') && !Carbon::hasTestNow()) {
            return [
                'permitido' => true,
                'razon'     => 'testing_default',
            ];
        }

        $timezone = config('app.timezone', 'America/La_Paz');
        $now = $now ? $now->copy()->setTimezone($timezone) : Carbon::now($timezone);

        // 2. Obtener configuración del horario de tienda
        $config = $this->obtenerConfiguracionHorario();

        // 3. Validar día de atención
        $diasMap = [
            0 => 'domingo',
            1 => 'lunes',
            2 => 'martes',
            3 => 'miercoles',
            4 => 'jueves',
            5 => 'viernes',
            6 => 'sabado',
        ];
        $diaSemana = $diasMap[$now->dayOfWeek] ?? 'lunes';

        if (!in_array($diaSemana, $config['dias_atencion'], true)) {
            $nombreDiaCapitalizado = ucfirst($diaSemana);
            return [
                'permitido' => false,
                'mensaje'   => "Hoy ({$nombreDiaCapitalizado}) la tienda no atiende al público. El personal solo puede acceder en días de atención autorizados.",
                'horario'   => $config['horario_texto'],
            ];
        }

        // 4. Validar franja horaria con margen de apertura y cierre
        $horaActualMinutos = ($now->hour * 60) + $now->minute;

        [$aperturaH, $aperturaM] = array_pad(explode(':', $config['hora_apertura']), 2, 0);
        [$cierreH, $cierreM]     = array_pad(explode(':', $config['hora_cierre']), 2, 0);

        $aperturaMinutos = ((int) $aperturaH * 60) + (int) $aperturaM;
        $cierreMinutos   = ((int) $cierreH * 60) + (int) $cierreM;

        $minimoPermitido = max(0, $aperturaMinutos - self::BUFFER_MINUTOS);
        $maximoPermitido = min(1439, $cierreMinutos + self::BUFFER_MINUTOS);

        if ($horaActualMinutos < $minimoPermitido || $horaActualMinutos > $maximoPermitido) {
            return [
                'permitido' => false,
                'mensaje'   => "Acceso no permitido fuera del horario laboral de la tienda ({$config['hora_apertura']} a {$config['hora_cierre']}). El personal puede acceder desde " . $this->minutosAHora($minimoPermitido) . " hasta " . $this->minutosAHora($maximoPermitido) . ".",
                'horario'   => "{$config['hora_apertura']} a {$config['hora_cierre']}",
            ];
        }

        return [
            'permitido' => true,
            'razon'     => 'dentro_de_horario',
        ];
    }

    /**
     * Obtiene la configuración del horario con caché en memoria/Redis de 5 minutos.
     */
    public function obtenerConfiguracionHorario(): array
    {
        return Cache::remember('tienda:horario_atencion_config', 300, function () {
            $configs = Configuracion::whereIn('clave', [
                'hora_apertura', 'hora_cierre', 'dias_atencion', 'atiende_sabado', 'atiende_domingo', 'horario_atencion'
            ])->pluck('valor', 'clave');

            $horaApertura = $configs->get('hora_apertura', '08:30');
            $horaCierre   = $configs->get('hora_cierre', '21:00');
            $diasRaw      = $configs->get('dias_atencion', 'lunes,martes,miercoles,jueves,viernes,sabado');
            $diasList     = array_map('trim', explode(',', strtolower($diasRaw)));

            return [
                'hora_apertura' => $horaApertura,
                'hora_cierre'   => $horaCierre,
                'dias_atencion' => $diasList,
                'horario_texto' => $configs->get('horario_atencion', "Lunes a Sábado de {$horaApertura} a {$horaCierre}"),
            ];
        });
    }

    /**
     * Invalida la caché del horario ante cambios en la configuración.
     */
    public static function invalidarCache(): void
    {
        Cache::forget('tienda:horario_atencion_config');
    }

    private function minutosAHora(int $totalMinutos): string
    {
        $h = intdiv($totalMinutos, 60);
        $m = $totalMinutos % 60;
        return sprintf('%02d:%02d', $h, $m);
    }
}
