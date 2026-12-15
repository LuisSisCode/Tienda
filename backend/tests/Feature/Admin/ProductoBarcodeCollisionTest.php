<?php

namespace Tests\Feature\Admin;

use App\Models\CategoriaInventario;
use App\Models\Producto;
use App\Services\ProductoService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class ProductoBarcodeCollisionTest extends TestCase
{
    use DatabaseTransactions;

    public function test_crear_producto_reintenta_y_genera_codigo_alternativo_ante_colision(): void
    {
        $inventario = \App\Models\Inventario::first() ?? \App\Models\Inventario::create(['nombre' => 'Inventario Test']);
        $categoria = CategoriaInventario::firstOrCreate(['nombre' => 'Cat Test Collision'], ['id_inventario' => $inventario->id_inventario]);

        $service = app(ProductoService::class);

        // Pre-generar un código que colisionaría si coincidiera
        $codigoPreexistente = $service->generarCodigoBarrasUnico($categoria->id_categoria);

        Producto::create([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => 'Producto Preexistente ' . rand(1000, 9999),
            'codigo_barras' => $codigoPreexistente,
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 50.00,
            'activo' => true,
        ]);

        $usuario = \App\Models\Usuario::first() ?? \App\Models\Usuario::factory()->create();

        // Crear nuevo producto sin especificar código de barras
        $nuevoProducto = $service->crearProducto([
            'id_categoria' => $categoria->id_categoria,
            'nombre_p' => 'Nuevo Producto Auto Barcode ' . rand(1000, 9999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 120.00,
        ], $usuario->id_usuario);

        $this->assertNotNull($nuevoProducto->codigo_barras);
        $this->assertDatabaseHas('productos', [
            'id_producto' => $nuevoProducto->id_producto,
            'codigo_barras' => $nuevoProducto->codigo_barras,
        ]);
    }
}
