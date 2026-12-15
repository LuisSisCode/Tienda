<?php

namespace Tests\Feature;

use App\Models\Auditoria;
use App\Models\Caja;
use App\Models\CategoriaInventario;
use App\Models\Cliente;
use App\Models\Inventario;
use App\Models\Producto;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Services\CajaService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Auth;
use Tests\TestCase;

class AuditoriaTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = Usuario::firstOrCreate(
            ['correo' => 'admin_test@americangiana.com'],
            [
                'nombre'     => 'Admin',
                'apellidos'  => 'Test',
                'contrasena' => \Illuminate\Support\Facades\Hash::make('Password123!'),
                'estado'     => \App\Enums\EstadoUsuario::ACTIVO->value,
            ]
        );

        Auth::login($this->admin);
    }

    public function test_crear_producto_registra_auditoria_crear(): void
    {
        $inventario = Inventario::create(['nombre' => 'Inv Test']);
        $cat = CategoriaInventario::create(['nombre' => 'Cat Test', 'id_inventario' => $inventario->id_inventario]);

        $producto = Producto::create([
            'id_categoria'        => $cat->id_categoria,
            'nombre_p'            => 'Blusa de Seda Test',
            'tipo_manejo'         => 'stock',
            'precio_venta_base'   => 85.00,
            'activo'              => true,
        ]);

        $auditoria = Auditoria::where('tabla_afectada', 'productos')
            ->where('id_registro', $producto->id_producto)
            ->where('accion', 'CREAR')
            ->first();

        $this->assertNotNull($auditoria);
        $this->assertEquals($this->admin->id_usuario, $auditoria->id_usuario);
        $this->assertNull($auditoria->datos_antes);
        $this->assertEquals('Blusa de Seda Test', $auditoria->datos_despues['nombre_p']);
    }

    public function test_actualizar_variante_registra_auditoria_con_diff(): void
    {
        $inventario = Inventario::create(['nombre' => 'Inv Test 2']);
        $cat = CategoriaInventario::create(['nombre' => 'Cat Test 2', 'id_inventario' => $inventario->id_inventario]);
        $producto = Producto::create([
            'id_categoria'      => $cat->id_categoria,
            'nombre_p'          => 'Pantalón Jeans Test',
            'tipo_manejo'       => 'stock',
            'precio_venta_base' => 110.00,
        ]);

        $talla = \App\Models\Talla::firstOrCreate(['valor' => '32'], ['tipo_talla' => 'Jeans']);
        $color = \App\Models\Color::firstOrCreate(['nombre' => 'Azul Marino']);

        $variante = VarianteProducto::create([
            'id_producto'  => $producto->id_producto,
            'id_talla'     => $talla->id_talla,
            'id_color'     => $color->id_color,
            'codigo_barra' => 'VAR-TEST-001',
            'stock_actual' => 10,
        ]);

        $variante->update([
            'stock_actual' => 15,
        ]);

        $auditoria = Auditoria::where('tabla_afectada', 'variantes_producto')
            ->where('id_registro', $variante->id_variante)
            ->where('accion', 'ACTUALIZAR')
            ->first();

        $this->assertNotNull($auditoria);
        $this->assertEquals(10, $auditoria->datos_antes['stock_actual']);
        $this->assertEquals(15, $auditoria->datos_despues['stock_actual']);
    }

    public function test_eliminar_cliente_registra_auditoria_eliminar(): void
    {
        $cliente = Cliente::create([
            'nombre'   => 'Carlos Test',
            'telefono' => '+59170000000',
        ]);

        $idCliente = $cliente->id_cliente;
        $cliente->delete();

        $auditoria = Auditoria::where('tabla_afectada', 'clientes')
            ->where('id_registro', $idCliente)
            ->where('accion', 'ELIMINAR')
            ->first();

        $this->assertNotNull($auditoria);
        $this->assertEquals('Carlos Test', $auditoria->datos_antes['nombre']);
        $this->assertNull($auditoria->datos_despues);
    }

    public function test_apertura_y_cierre_caja_registra_acciones_especiales(): void
    {
        \App\Models\Caja::where('estado', 'abierta')->update(['estado' => 'cerrada', 'fecha_cierre' => now()]);
        $cajaService = new CajaService();

        $caja = $cajaService->abrirCaja(100.00, $this->admin->id_usuario, 'Apertura Test');
        usleep(10000);
        $cajaService->cerrarCaja(100.00, $this->admin->id_usuario, 'Cierre Test');

        $auditoriaAbrir = Auditoria::where('tabla_afectada', 'cajas')
            ->where('id_registro', $caja->id_caja)
            ->where('accion', 'ABRIR_CAJA')
            ->first();

        $auditoriaCerrar = Auditoria::where('tabla_afectada', 'cajas')
            ->where('id_registro', $caja->id_caja)
            ->where('accion', 'CIERRE_CAJA')
            ->first();

        $this->assertNotNull($auditoriaAbrir);
        $this->assertNotNull($auditoriaCerrar);
        $this->assertEquals(100.00, $auditoriaAbrir->datos_despues['monto_apertura']);
        $this->assertEquals(100.00, $auditoriaCerrar->datos_despues['monto_cierre']);
    }
}
