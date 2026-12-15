<?php

namespace Tests\Feature\Admin;

use App\Enums\EstadoUsuario;
use App\Models\Rol;
use App\Models\Usuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;
use Symfony\Component\HttpFoundation\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;

class UsuarioControllerTest extends TestCase
{
    use DatabaseTransactions;

    private Rol $adminRol;
    private Rol $empleadoRol;
    private Usuario $admin1;
    private Usuario $encargado;

    protected function setUp(): void
    {
        parent::setUp();

        // En lugar de borrar (que rompe FKs), desactivamos todos los usuarios existentes en la base de datos
        // para que no afecten los conteos de administradores activos de nuestros tests.
        Usuario::query()->update(['estado' => EstadoUsuario::INACTIVO]);

        $this->adminRol = Rol::firstOrCreate(
            ['nombre' => 'Administrador'],
            ['descripcion' => 'Rol de Administrador']
        );

        $this->empleadoRol = Rol::firstOrCreate(
            ['nombre' => 'Encargado'],
            ['descripcion' => 'Rol de Encargado']
        );

        // Crear/obtener módulo de Usuarios y otorgar todos los permisos al Encargado
        $moduloId = DB::table('modulos')->where('nombre', 'Usuarios')->value('id_modulo');
        if (!$moduloId) {
            $moduloId = DB::table('modulos')->insertGetId([
                'nombre' => 'Usuarios',
                'descripcion' => 'Gestión de usuarios'
            ]);
        }

        DB::table('permisos_rol_modulo')->updateOrInsert(
            ['id_rol' => $this->empleadoRol->id_rol, 'id_modulo' => $moduloId],
            [
                'puede_ver' => true,
                'puede_crear' => true,
                'puede_editar' => true,
                'puede_eliminar' => true,
                'puede_revertir' => false,
            ]
        );

        // Limpiar caché de permisos
        Cache::flush();

        // Crear un admin activo de referencia
        $this->admin1 = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'Uno',
            'correo' => 'admin.uno@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO
        ]);
        $this->admin1->roles()->attach($this->adminRol->id_rol);

        // Crear un encargado activo que actuará como actor con permisos
        $this->encargado = Usuario::create([
            'nombre' => 'Encargado',
            'apellidos' => 'Test',
            'correo' => 'encargado.test@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO
        ]);
        $this->encargado->roles()->attach($this->empleadoRol->id_rol);
    }

    public function test_cannot_deactivate_last_active_administrator(): void
    {
        // El único admin activo es admin1. El encargado con permisos intenta desactivarlo.
        $token = $this->encargado->createToken('test_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->putJson("/api/admin/usuarios/{$this->admin1->id_usuario}", [
            'estado' => 'inactivo'
        ]);

        $response->assertStatus(422);
        $response->assertJsonFragment([
            'message' => 'No se puede desactivar/eliminar al último administrador activo del sistema.'
        ]);
    }

    public function test_cannot_delete_last_active_administrator(): void
    {
        // El único admin activo es admin1. El encargado intenta eliminarlo.
        $token = $this->encargado->createToken('test_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->deleteJson("/api/admin/usuarios/{$this->admin1->id_usuario}");

        $response->assertStatus(409); // El controller captura UsuarioException y retorna 409 para conflictos de borrado
        $response->assertJsonFragment([
            'message' => 'No se puede desactivar/eliminar al último administrador activo del sistema.'
        ]);

        $this->assertEquals(EstadoUsuario::ACTIVO, $this->admin1->fresh()->estado);
    }

    public function test_cannot_remove_admin_role_from_last_active_administrator(): void
    {
        // El único admin activo es admin1.
        $token = $this->admin1->createToken('test_token')->plainTextToken;

        // Intenta quitarse a sí mismo el rol de administrador, asignándose solo el de encargado
        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->putJson("/api/admin/usuarios/{$this->admin1->id_usuario}", [
            'roles' => [$this->empleadoRol->id_rol]
        ]);

        $response->assertStatus(422);
        $response->assertJsonFragment([
            'message' => 'No se puede desactivar/eliminar al último administrador activo del sistema.'
        ]);
    }

    public function test_can_deactivate_administrator_if_there_are_multiple_active(): void
    {
        // Creamos un segundo admin activo
        $admin2 = Usuario::create([
            'nombre' => 'Admin',
            'apellidos' => 'Dos',
            'correo' => 'admin.dos@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO
        ]);
        $admin2->roles()->attach($this->adminRol->id_rol);

        // El encargado intenta desactivar a admin2. Como admin1 sigue activo, debe proceder.
        $token = $this->encargado->createToken('test_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->putJson("/api/admin/usuarios/{$admin2->id_usuario}", [
            'estado' => 'inactivo'
        ]);

        $response->assertStatus(Response::HTTP_OK);
        $this->assertEquals(EstadoUsuario::INACTIVO, $admin2->fresh()->estado);
    }

    public function test_login_failure_increments_attempts_and_locks_account_after_5_failures(): void
    {
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        \Illuminate\Support\Facades\RateLimiter::shouldReceive('tooManyAttempts')->andReturn(false);
        \Illuminate\Support\Facades\RateLimiter::shouldReceive('hit');
        \Illuminate\Support\Facades\RateLimiter::shouldReceive('clear');

        $user = Usuario::create([
            'nombre' => 'Test',
            'apellidos' => 'Lockout',
            'correo' => 'test.lockout@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO
        ]);
        $user->roles()->attach($this->empleadoRol->id_rol);

        // 4 Intentos fallidos
        for ($i = 0; $i < 4; $i++) {
            $response = $this->postJson('/api/admin/auth/login', [
                'correo' => 'test.lockout@mitienda.com',
                'contrasena' => 'WrongPass'
            ]);
            $response->assertStatus(Response::HTTP_UNAUTHORIZED);
        }

        $user = $user->fresh();
        $this->assertEquals(4, $user->intentos_fallidos);
        $this->assertNull($user->bloqueado_hasta);

        // 5to intento fallido
        $response = $this->postJson('/api/admin/auth/login', [
            'correo' => 'test.lockout@mitienda.com',
            'contrasena' => 'WrongPass'
        ]);
        $response->assertStatus(Response::HTTP_UNAUTHORIZED);

        $user = $user->fresh();
        $this->assertEquals(5, $user->intentos_fallidos);
        $this->assertNotNull($user->bloqueado_hasta);
        $this->assertTrue($user->bloqueado_hasta->isFuture());

        // Intento mientras está bloqueado: rechazo inmediato sin volver a incrementar
        $response = $this->postJson('/api/admin/auth/login', [
            'correo' => 'test.lockout@mitienda.com',
            'contrasena' => 'WrongPass'
        ]);
        $response->assertStatus(Response::HTTP_UNAUTHORIZED);
        $this->assertEquals(5, $user->fresh()->intentos_fallidos);
    }

    public function test_successful_login_resets_lockout_fields(): void
    {
        $user = Usuario::create([
            'nombre' => 'Test',
            'apellidos' => 'Lockout',
            'correo' => 'test.lockout@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'intentos_fallidos' => 3
        ]);
        $user->roles()->attach($this->empleadoRol->id_rol);

        $response = $this->postJson('/api/admin/auth/login', [
            'correo' => 'test.lockout@mitienda.com',
            'contrasena' => 'StrongPass123!'
        ]);
        $response->assertStatus(Response::HTTP_OK);

        $user = $user->fresh();
        $this->assertEquals(0, $user->intentos_fallidos);
        $this->assertNull($user->bloqueado_hasta);
    }

    public function test_unlock_endpoint_resets_lockout_fields(): void
    {
        $user = Usuario::create([
            'nombre' => 'Test',
            'apellidos' => 'Lockout',
            'correo' => 'test.lockout@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'intentos_fallidos' => 5,
            'bloqueado_hasta' => now()->addMinutes(15)
        ]);
        $user->roles()->attach($this->empleadoRol->id_rol);

        $token = $this->admin1->createToken('test_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->postJson("/api/admin/usuarios/{$user->id_usuario}/unlock");

        $response->assertStatus(Response::HTTP_OK);
        
        $user = $user->fresh();
        $this->assertEquals(0, $user->intentos_fallidos);
        $this->assertNull($user->bloqueado_hasta);
    }

    public function test_deleting_user_with_business_history_succeeds_as_soft_delete(): void
    {
        $user = Usuario::create([
            'nombre' => 'Test',
            'apellidos' => 'History',
            'correo' => 'test.history@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now()
        ]);
        $user->roles()->attach($this->empleadoRol->id_rol);

        $categoriaId = DB::table('categoria_inventarios')->value('id_categoria');
        if (!$categoriaId) {
            $inventarioId = DB::table('inventarios')->value('id_inventario') 
                ?? DB::table('inventarios')->insertGetId([
                    'nombre_i' => 'Inventario Test',
                    'creado_en' => now(),
                    'actualizado_en' => now()
                ], 'id_inventario');

            $categoriaId = DB::table('categoria_inventarios')->insertGetId([
                'nombre' => 'Categoria Test ' . uniqid(),
                'id_inventario' => $inventarioId,
                'creado_en' => now(),
                'actualizado_en' => now()
            ], 'id_categoria');
        }

        // Crear un producto asociado al usuario
        DB::table('productos')->insert([
            'id_categoria' => $categoriaId,
            'nombre_p' => 'Producto Test',
            'tipo_manejo' => 'lote',
            'precio_venta_base' => 10.00,
            'creado_por' => $user->id_usuario,
            'creado_en' => now(),
            'actualizado_en' => now()
        ]);

        $token = $this->admin1->createToken('test_token')->plainTextToken;

        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->deleteJson("/api/admin/usuarios/{$user->id_usuario}");

        $response->assertStatus(Response::HTTP_OK);
        $response->assertJsonFragment([
            'message' => 'Usuario desactivado correctamente.'
        ]);

        $this->assertEquals(EstadoUsuario::INACTIVO, $user->fresh()->estado);
    }

    public function test_inactive_user_cannot_access_auth_endpoints(): void
    {
        $user = Usuario::create([
            'nombre' => 'Test',
            'apellidos' => 'InactiveAccess',
            'correo' => 'test.inactive@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::ACTIVO,
            'correo_verificado_en' => now()
        ]);
        $user->roles()->attach($this->empleadoRol->id_rol);

        $token = $user->createToken('test_token')->plainTextToken;

        // Cambiar su estado a inactivo en la base de datos
        $user->estado = EstadoUsuario::INACTIVO;
        $user->save();

        // 1. Intentar acceder a /auth/me
        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->getJson('/api/admin/auth/me');

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $response->assertJsonFragment([
            'message' => 'Cuenta inactiva. Contacta a un administrador.'
        ]);

        // 2. Intentar acceder a /auth/mfa/disable
        $response2 = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->postJson('/api/admin/auth/mfa/disable', [
            'otp_code' => '123456',
            'contrasena' => 'StrongPass123!'
        ]);

        $response2->assertStatus(Response::HTTP_FORBIDDEN);
        $response2->assertJsonFragment([
            'message' => 'Cuenta inactiva. Contacta a un administrador.'
        ]);
    }

    public function test_inactive_user_cannot_login(): void
    {
        $user = Usuario::create([
            'nombre' => 'Test',
            'apellidos' => 'InactiveLogin',
            'correo' => 'test.inactivelogin@mitienda.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('StrongPass123!'),
            'password_changed' => true,
            'estado' => EstadoUsuario::INACTIVO,
            'correo_verificado_en' => now()
        ]);
        $user->roles()->attach($this->empleadoRol->id_rol);

        $response = $this->postJson('/api/admin/auth/login', [
            'correo' => 'test.inactivelogin@mitienda.com',
            'contrasena' => 'StrongPass123!'
        ]);

        $response->assertStatus(Response::HTTP_FORBIDDEN);
        $response->assertJsonFragment([
            'message' => 'Tu cuenta está inactiva. Contacta al administrador.'
        ]);
    }

    public function test_login_with_non_existent_user_returns_unauthorized_instead_of_crashing(): void
    {
        $response = $this->postJson('/api/admin/auth/login', [
            'correo' => 'nonexistent.user@mitienda.com',
            'contrasena' => 'SomePassword123!'
        ]);

        $response->assertStatus(Response::HTTP_UNAUTHORIZED);
        $response->assertJsonFragment([
            'message' => 'Las credenciales proporcionadas son incorrectas.'
        ]);
    }

    public function test_newly_created_user_can_authenticate_with_temporary_password_and_is_forced_to_change_it(): void
    {
        $token = $this->admin1->createToken('admin_token')->plainTextToken;

        // 1. Crear nuevo usuario
        $response = $this->withHeaders([
            'Authorization' => 'Bearer ' . $token,
            'Accept' => 'application/json'
        ])->postJson('/api/admin/usuarios', [
            'nombre' => 'Test',
            'apellidos' => 'Temporal',
            'correo' => 'test.temporal@mitienda.com',
            'cargo' => 'Cajera',
            'roles' => [$this->empleadoRol->id_rol]
        ]);

        $response->assertStatus(201);
        $contrasenaTemporal = $response->json('data.contrasena_temporal');
        $this->assertNotEmpty($contrasenaTemporal);

        // Activar al usuario simulando verificación de correo
        $usuario = Usuario::where('correo', 'test.temporal@mitienda.com')->first();
        $usuario->estado = EstadoUsuario::ACTIVO;
        $usuario->correo_verificado_en = now();
        $usuario->save();

        // 2. Intentar iniciar sesión con la contraseña temporal
        $loginResponse = $this->postJson('/api/admin/auth/login', [
            'correo' => 'test.temporal@mitienda.com',
            'contrasena' => $contrasenaTemporal
        ]);

        // Debe retornar success con password_changed = false (flujo de primer acceso)
        $loginResponse->assertStatus(200);
        $loginResponse->assertJsonFragment([
            'success' => true,
            'password_changed' => false
        ]);
    }
}
