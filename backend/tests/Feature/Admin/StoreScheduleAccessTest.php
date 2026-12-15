<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoUsuario;
use App\Models\Configuracion;
use App\Models\Rol;
use App\Models\Usuario;
use App\Services\Auth\HorarioTiendaService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Tests\TestCase;

class StoreScheduleAccessTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $admin;
    private Usuario $encargado;
    private HorarioTiendaService $horarioService;

    protected function setUp(): void
    {
        parent::setUp();

        $this->horarioService = app(HorarioTiendaService::class);
        HorarioTiendaService::invalidarCache();

        $adminRol = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $encargadoRol = Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );

        // Crear/obtener módulo de Inventario y otorgar permisos
        $moduloId = DB::table('modulos')->where('nombre', 'Inventario')->value('id_modulo');
        if (!$moduloId) {
            $moduloId = DB::table('modulos')->insertGetId([
                'nombre' => 'Inventario',
                'descripcion' => 'Gestión de inventario'
            ]);
        }

        DB::table('permisos_rol_modulo')->updateOrInsert(
            ['id_rol' => $encargadoRol->id_rol, 'id_modulo' => $moduloId],
            [
                'puede_ver'      => true,
                'puede_crear'    => true,
                'puede_editar'   => true,
                'puede_eliminar' => false,
                'puede_revertir' => false,
            ]
        );

        $this->admin = Usuario::create([
            'nombre'               => 'Admin',
            'apellidos'            => 'Principal',
            'correo'               => 'admin.schedule@boutique.com',
            'contrasena'           => bcrypt('AdminSecure123!'),
            'estado'               => EstadoUsuario::ACTIVO,
            'password_changed'     => true,
            'correo_verificado_en' => now(),
        ]);
        $this->admin->roles()->attach($adminRol->id_rol);
        $this->admin->load('roles');

        $this->encargado = Usuario::create([
            'nombre'               => 'Encargado',
            'apellidos'            => 'Tienda',
            'correo'               => 'encargado.schedule@boutique.com',
            'contrasena'           => bcrypt('Encargado123!'),
            'estado'               => EstadoUsuario::ACTIVO,
            'password_changed'     => true,
            'correo_verificado_en' => now(),
        ]);
        $this->encargado->roles()->attach($encargadoRol->id_rol);
        $this->encargado->load('roles');

        // Configurar horario de prueba: Lunes a Sábado de 09:00 a 20:00
        Configuracion::updateOrCreate(['clave' => 'hora_apertura'], ['valor' => '09:00']);
        Configuracion::updateOrCreate(['clave' => 'hora_cierre'], ['valor' => '20:00']);
        Configuracion::updateOrCreate(['clave' => 'dias_atencion'], ['valor' => 'lunes,martes,miercoles,jueves,viernes,sabado']);
        HorarioTiendaService::invalidarCache();
    }

    public function test_admin_has_unrestricted_access_at_midnight(): void
    {
        // Domingo medianoche (fuera de horario y en día no laboral)
        $midnightSunday = Carbon::create(2026, 8, 30, 0, 30, 0, 'America/La_Paz');
        Carbon::setTestNow($midnightSunday);

        $check = $this->horarioService->usuarioPuedeOperar($this->admin, $midnightSunday);
        $this->assertTrue($check['permitido']);
        $this->assertSame('admin_unrestricted', $check['razon']);

        Carbon::setTestNow();
    }

    public function test_encargado_allowed_during_store_hours_with_mobile_data_ip(): void
    {
        // Miércoles 14:30 (pleno horario de atención)
        $wednesdayAfternoon = Carbon::create(2026, 8, 26, 14, 30, 0, 'America/La_Paz');
        Carbon::setTestNow($wednesdayAfternoon);

        // Login desde IP de red celular / datos móviles (e.g. 181.188.x.x Entel Bolivia)
        $response = $this->withServerVariables(['REMOTE_ADDR' => '181.188.10.45'])
            ->postJson('/api/admin/auth/login', [
                'correo'     => 'encargado.schedule@boutique.com',
                'contrasena' => 'Encargado123!',
            ]);

        $response->assertStatus(Response::HTTP_OK);
        $this->assertTrue($response->json('success'));

        Carbon::setTestNow();
    }

    public function test_encargado_allowed_during_45_min_opening_and_closing_buffer(): void
    {
        // 08:20 (40 minutos antes de apertura de 09:00 -> para apertura de caja)
        $morningBuffer = Carbon::create(2026, 8, 26, 8, 20, 0, 'America/La_Paz');
        $checkMorning = $this->horarioService->usuarioPuedeOperar($this->encargado, $morningBuffer);
        $this->assertTrue($checkMorning['permitido']);

        // 20:40 (40 minutos después de cierre de 20:00 -> para arqueo y cierre de caja)
        $eveningBuffer = Carbon::create(2026, 8, 26, 20, 40, 0, 'America/La_Paz');
        $checkEvening = $this->horarioService->usuarioPuedeOperar($this->encargado, $eveningBuffer);
        $this->assertTrue($checkEvening['permitido']);
    }

    public function test_encargado_blocked_outside_store_hours_at_night(): void
    {
        // Miércoles 23:00 (fuera de horario de tienda)
        $lateNight = Carbon::create(2026, 8, 26, 23, 0, 0, 'America/La_Paz');
        Carbon::setTestNow($lateNight);

        $response = $this->withServerVariables(['REMOTE_ADDR' => '181.188.10.45'])
            ->postJson('/api/admin/auth/login', [
                'correo'     => 'encargado.schedule@boutique.com',
                'contrasena' => 'Encargado123!',
            ]);

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $this->assertFalse($response->json('success'));
        $this->assertSame('OUTSIDE_STORE_HOURS', $response->json('error'));

        Carbon::setTestNow();
    }

    public function test_middleware_blocks_encargado_requests_outside_store_hours(): void
    {
        // Miércoles 23:30 (fuera de horario)
        $lateNight = Carbon::create(2026, 8, 26, 23, 30, 0, 'America/La_Paz');
        Carbon::setTestNow($lateNight);

        $token = $this->encargado->createToken('test_encargado_token')->plainTextToken;

        $response = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/productos');

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $this->assertSame('OUTSIDE_STORE_HOURS', $response->json('error'));

        Carbon::setTestNow();
    }

    public function test_middleware_allows_admin_requests_outside_store_hours(): void
    {
        // Miércoles 23:30 (fuera de horario de tienda)
        $lateNight = Carbon::create(2026, 8, 26, 23, 30, 0, 'America/La_Paz');
        Carbon::setTestNow($lateNight);

        $adminToken = $this->admin->createToken('test_admin_token')->plainTextToken;
        $adminResponse = $this->withHeader('Authorization', "Bearer {$adminToken}")
            ->getJson('/api/admin/productos');

        $adminResponse->assertStatus(Response::HTTP_OK);

        Carbon::setTestNow();
    }
}
