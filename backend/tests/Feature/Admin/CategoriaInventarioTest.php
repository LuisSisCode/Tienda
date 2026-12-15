<?php

namespace Tests\Feature\Admin;

use App\Models\CategoriaInventario;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\Inventario;
use App\Models\Rol;
use App\Models\Usuario;
use App\Enums\EstadoUsuario;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CategoriaInventarioTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $user;
    private Inventario $inventario1;
    private Inventario $inventario2;

    protected function setUp(): void
    {
        parent::setUp();

        $rol = Rol::firstOrCreate(['nombre' => 'Administrador']);
        $modulo = Modulo::firstOrCreate(['nombre' => 'Inventario']);

        PermisoRolModulo::updateOrCreate([
            'id_rol' => $rol->id_rol,
            'id_modulo' => $modulo->id_modulo,
        ], [
            'puede_ver' => true,
            'puede_crear' => true,
            'puede_editar' => true,
            'puede_eliminar' => true,
        ]);

        $this->user = Usuario::create([
            'nombre' => 'Test',
            'apellidos' => 'User',
            'correo' => 'test_user_' . rand(1000, 9999) . '@test.com',
            'contrasena' => \Illuminate\Support\Facades\Hash::make('password123'),
            'estado' => EstadoUsuario::ACTIVO,
            'password_changed' => true,
        ]);
        $this->user->roles()->attach($rol->id_rol);

        $this->inventario1 = Inventario::create(['nombre' => 'Inventario Uno ' . rand(1000, 9999)]);
        $this->inventario2 = Inventario::create(['nombre' => 'Inventario Dos ' . rand(1000, 9999)]);
    }

    public function test_creacion_de_categoria_flujo_normal(): void
    {
        Sanctum::actingAs($this->user);

        $response = $this->postJson('/api/admin/categorias-inventario', [
            'id_inventario' => $this->inventario1->id_inventario,
            'nombre' => 'Categoria Unica',
            'descripcion' => 'Una descripcion'
        ]);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('data.nombre', 'Categoria Unica');
    }

    public function test_creacion_de_categoria_duplicada_en_mismo_inventario_falla_validacion(): void
    {
        Sanctum::actingAs($this->user);

        CategoriaInventario::create([
            'id_inventario' => $this->inventario1->id_inventario,
            'nombre' => 'Repetida',
        ]);

        $response = $this->postJson('/api/admin/categorias-inventario', [
            'id_inventario' => $this->inventario1->id_inventario,
            'nombre' => 'Repetida',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['nombre']);
    }

    public function test_creacion_de_categoria_con_mismo_nombre_en_diferentes_inventarios_es_valida(): void
    {
        Sanctum::actingAs($this->user);

        CategoriaInventario::create([
            'id_inventario' => $this->inventario1->id_inventario,
            'nombre' => 'Repetida',
        ]);

        $response = $this->postJson('/api/admin/categorias-inventario', [
            'id_inventario' => $this->inventario2->id_inventario,
            'nombre' => 'Repetida',
        ]);

        $response->assertStatus(201);
    }

    public function test_edicion_de_categoria_flujo_normal(): void
    {
        Sanctum::actingAs($this->user);

        $cat = CategoriaInventario::create([
            'id_inventario' => $this->inventario1->id_inventario,
            'nombre' => 'Original',
        ]);

        $response = $this->putJson("/api/admin/categorias-inventario/{$cat->id_categoria}", [
            'nombre' => 'Modificado',
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('data.nombre', 'Modificado');
    }
}
