<?php

namespace Tests\Feature\Admin;

use App\Models\CategoriaInventario;
use App\Models\Modulo;
use App\Models\PermisoRolModulo;
use App\Models\Producto;
use App\Models\Inventario;
use App\Models\MarcaP;
use App\Models\Rol;
use App\Models\Usuario;
use App\Models\VarianteProducto;
use App\Models\PiezaUnica;
use App\Enums\EstadoUsuario;
use App\Enums\TipoManejoProducto;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProductoBusinessRulesTest extends TestCase
{
    use DatabaseTransactions;

    private Usuario $user;
    private CategoriaInventario $categoria;

    protected function setUp(): void
    {
        parent::setUp();
        \Illuminate\Support\Facades\Cache::flush();

        $rol = Rol::firstOrCreate(['nombre' => 'Administrador']);
        $modulo = Modulo::where('nombre', 'Inventario')->first() ?? Modulo::create(['nombre' => 'Inventario']);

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
            'activo' => true,
        ]);
        $this->user->roles()->attach($rol->id_rol);
        $this->user->unsetRelation('roles');
        \Illuminate\Support\Facades\Cache::forget(\App\Services\RolService::CACHE_KEY_ROL_PERMISOS . $rol->id_rol);

        $inventario = Inventario::create(['nombre' => 'Inventario ' . rand(1000, 9999)]);
        $this->categoria = CategoriaInventario::create([
            'nombre' => 'Categoria ' . rand(1000, 9999),
            'id_inventario' => $inventario->id_inventario
        ]);

        // Mock ImageOptimizerService to avoid temp directory readability issues on Windows/sandbox
        $mockOptimizer = \Mockery::mock(\App\Services\ImageOptimizerService::class);
        $mockOptimizer->shouldReceive('subirImagenProducto')
            ->andReturn('http://dummy.url/photo.webp');
        $mockOptimizer->shouldReceive('eliminarArchivoPorUrl')
            ->andReturn(true);
        $this->app->instance(\App\Services\ImageOptimizerService::class, $mockOptimizer);
    }

    public function test_stock_minimo_is_null_for_pieza_unica_products(): void
    {
        Sanctum::actingAs($this->user);

        // Upload a dummy file for the photo
        $file = \Illuminate\Http\UploadedFile::fake()->image('front.jpg');

        $response = $this->postJson('/api/admin/productos', [
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Pieza Unica Test ' . rand(1000, 9999),
            'tipo_manejo' => 'pieza_unica',
            'precio_venta_base' => 150.00,
            'foto_frente' => $file,
            'stock_minimo' => 5 // should be excluded and forced to null
        ]);

        $response->assertStatus(201);
        $productId = $response->json('data.id');

        $this->assertDatabaseHas('productos', [
            'id_producto' => $productId,
            'tipo_manejo' => 'pieza_unica',
            'stock_minimo' => null
        ]);
    }

    public function test_can_change_tipo_manejo_and_archives_existing_inventory(): void
    {
        Sanctum::actingAs($this->user);

        // Create a product of type stock
        $file = \Illuminate\Http\UploadedFile::fake()->image('front.jpg');
        $response = $this->postJson('/api/admin/productos', [
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Stock Product ' . rand(1000, 9999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 100.00,
            'foto_frente' => $file,
            'stock_minimo' => 2
        ]);
        $response->assertStatus(201);
        $productId = $response->json('data.id');

        // Create a variant for it
        VarianteProducto::create([
            'id_producto' => $productId,
            'codigo_barra' => 'VAR-' . rand(1000, 9999),
            'stock_actual' => 10,
        ]);

        $updateResponse = $this->putJson("/api/admin/productos/{$productId}", [
            'tipo_manejo' => 'pieza_unica'
        ]);

        $updateResponse->assertStatus(200);
        $this->assertDatabaseHas('variantes_producto', [
            'id_producto' => $productId,
            'activo' => false
        ]);
        $this->assertDatabaseHas('productos', [
            'id_producto' => $productId,
            'tipo_manejo' => 'pieza_unica'
        ]);
    }

    public function test_can_set_permite_alquiler_true_for_stock_products(): void
    {
        Sanctum::actingAs($this->user);

        $file = \Illuminate\Http\UploadedFile::fake()->image('front.jpg');

        $response = $this->postJson('/api/admin/productos', [
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Stock Alquiler Product ' . rand(1000, 9999),
            'tipo_manejo' => 'stock',
            'precio_venta_base' => 100.00,
            'foto_frente' => $file,
            'stock_minimo' => 2,
            'permite_alquiler' => true,
            'precio_alquiler_base' => 50.00
        ]);

        $response->assertStatus(201);
        $this->assertTrue((bool) $response->json('data.permite_alquiler'));
        $this->assertEquals(50.00, (float) $response->json('data.precio_alquiler_base'));
    }

    public function test_permite_alquiler_defaults_false_for_new_pieza_unica_products(): void
    {
        Sanctum::actingAs($this->user);

        $file = \Illuminate\Http\UploadedFile::fake()->image('front.jpg');

        $response = $this->postJson('/api/admin/productos', [
            'id_categoria' => $this->categoria->id_categoria,
            'nombre_p' => 'Pieza Unica Defaults ' . rand(1000, 9999),
            'tipo_manejo' => 'pieza_unica',
            'precio_venta_base' => 100.00,
            'foto_frente' => $file,
        ]);

        $response->assertStatus(201);
        $productId = $response->json('data.id');

        $this->assertDatabaseHas('productos', [
            'id_producto' => $productId,
            'permite_alquiler' => false
        ]);
    }

    public function test_cannot_manually_set_estado_vendida_or_alquilada_on_pieza_unica(): void
    {
        Sanctum::actingAs($this->user);

        $prod = Producto::create([
            'id_categoria'      => $this->categoria->id_categoria,
            'nombre_p'          => 'Pieza State Test ' . rand(1000, 9999),
            'tipo_manejo'       => 'pieza_unica',
            'precio_venta_base' => 250.00,
            'creado_por'        => $this->user->id_usuario,
            'actualizado_por'   => $this->user->id_usuario,
        ]);

        $pieza = \App\Models\PiezaUnica::create([
            'id_producto'  => $prod->id_producto,
            'codigo_barra' => 'PZ-TEST-' . rand(1000, 9999),
            'estado'       => \App\Enums\EstadoPieza::DISPONIBLE,
        ]);

        // Intento de forzar estado 'alquilada' manualmente
        $responseAlq = $this->putJson("/api/admin/piezas/{$pieza->id_pieza}", [
            'estado' => 'alquilada',
        ]);
        $responseAlq->assertStatus(422);

        // Intento de forzar estado 'vendida' manualmente
        $responseVen = $this->putJson("/api/admin/piezas/{$pieza->id_pieza}", [
            'estado' => 'vendida',
        ]);
        $responseVen->assertStatus(422);

        // Transición permitida: 'reservada'
        $responseRes = $this->putJson("/api/admin/piezas/{$pieza->id_pieza}", [
            'estado' => 'reservada',
        ]);
        $responseRes->assertStatus(200);
        $this->assertEquals('reservada', $pieza->fresh()->estado->value);
    }

    public function test_stock_product_with_zero_stock_minimo_persists_in_database(): void
    {
        Sanctum::actingAs($this->user);

        $file = \Illuminate\Http\UploadedFile::fake()->image('front.jpg');

        $response = $this->postJson('/api/admin/productos', [
            'id_categoria'         => $this->categoria->id_categoria,
            'nombre_p'             => 'Stock Zero Min ' . rand(1000, 9999),
            'tipo_manejo'          => 'stock',
            'precio_venta_base'    => 150.00,
            'foto_frente'          => $file,
            'stock_minimo'         => 0,
            'permite_alquiler'     => true,
            'precio_alquiler_base' => 45.00,
        ]);

        $response->assertStatus(201);
        $productId = $response->json('data.id');

        $this->assertDatabaseHas('productos', [
            'id_producto'          => $productId,
            'tipo_manejo'          => 'stock',
            'stock_minimo'         => 0,
            'permite_alquiler'     => true,
            'precio_alquiler_base' => 45.00,
        ]);
    }

    public function test_stock_product_rental_price_is_required_when_permite_alquiler_true(): void
    {
        Sanctum::actingAs($this->user);

        $file = \Illuminate\Http\UploadedFile::fake()->image('front.jpg');

        $response = $this->postJson('/api/admin/productos', [
            'id_categoria'      => $this->categoria->id_categoria,
            'nombre_p'          => 'Stock Missing Rent Price ' . rand(1000, 9999),
            'tipo_manejo'       => 'stock',
            'precio_venta_base' => 150.00,
            'foto_frente'       => $file,
            'stock_minimo'      => 2,
            'permite_alquiler'  => true,
            // precio_alquiler_base omitido intencionalmente
        ]);

        $response->assertStatus(422);
        $this->assertArrayHasKey('precio_alquiler_base', $response->json('errors'));
    }

    public function test_stock_product_stock_minimo_cannot_be_negative(): void
    {
        Sanctum::actingAs($this->user);

        $file = \Illuminate\Http\UploadedFile::fake()->image('front.jpg');

        $response = $this->postJson('/api/admin/productos', [
            'id_categoria'      => $this->categoria->id_categoria,
            'nombre_p'          => 'Stock Neg Min ' . rand(1000, 9999),
            'tipo_manejo'       => 'stock',
            'precio_venta_base' => 150.00,
            'foto_frente'       => $file,
            'stock_minimo'      => -1,
        ]);

        $response->assertStatus(422);
        $this->assertArrayHasKey('stock_minimo', $response->json('errors'));
    }

    public function test_updating_stock_product_permite_alquiler_and_stock_minimo_persists_in_database(): void
    {
        Sanctum::actingAs($this->user);

        $prod = Producto::create([
            'id_categoria'         => $this->categoria->id_categoria,
            'nombre_p'             => 'Stock Update Test ' . rand(1000, 9999),
            'tipo_manejo'          => 'stock',
            'stock_minimo'         => 3,
            'permite_alquiler'     => false,
            'precio_venta_base'    => 200.00,
            'creado_por'           => $this->user->id_usuario,
            'actualizado_por'      => $this->user->id_usuario,
        ]);

        $response = $this->putJson("/api/admin/productos/{$prod->id_producto}", [
            'stock_minimo'         => 0,
            'permite_alquiler'     => true,
            'precio_alquiler_base' => 75.50,
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('productos', [
            'id_producto'          => $prod->id_producto,
            'stock_minimo'         => 0,
            'permite_alquiler'     => true,
            'precio_alquiler_base' => 75.50,
        ]);
    }

    public function test_search_by_name_matches_word_prefixes_and_not_arbitrary_substrings(): void
    {
        Sanctum::actingAs($this->user);

        // Crear productos de prueba
        $prodRamo = Producto::create([
            'id_categoria'      => $this->categoria->id_categoria,
            'nombre_p'          => 'Ramo de novia floral ' . rand(1000, 9999),
            'tipo_manejo'       => 'stock',
            'precio_venta_base' => 100.00,
            'creado_por'        => $this->user->id_usuario,
            'actualizado_por'   => $this->user->id_usuario,
        ]);

        $prodSolera = Producto::create([
            'id_categoria'      => $this->categoria->id_categoria,
            'nombre_p'          => 'Solera elegante ' . rand(1000, 9999),
            'tipo_manejo'       => 'stock',
            'precio_venta_base' => 120.00,
            'creado_por'        => $this->user->id_usuario,
            'actualizado_por'   => $this->user->id_usuario,
        ]);

        $prodDorado = Producto::create([
            'id_categoria'      => $this->categoria->id_categoria,
            'nombre_p'          => 'Vestido de 15 de novia dorado ' . rand(1000, 9999),
            'tipo_manejo'       => 'stock',
            'precio_venta_base' => 250.00,
            'creado_por'        => $this->user->id_usuario,
            'actualizado_por'   => $this->user->id_usuario,
        ]);

        // Buscar por "ra"
        $response = $this->getJson("/api/admin/productos?id_categoria={$this->categoria->id_categoria}&buscar=ra");
        $response->assertStatus(200);

        $data = $response->json('data');
        $ids = collect($data)->pluck('id')->all();

        // Debe incluir 'Ramo de novia'
        $this->assertContains($prodRamo->id_producto, $ids);

        // NO debe incluir 'Solera' (termina en 'ra', no empieza con 'ra')
        $this->assertNotContains($prodSolera->id_producto, $ids);

        // NO debe incluir 'Vestido de 15 de novia dorado' ('ra' está en medio de 'dorado')
        $this->assertNotContains($prodDorado->id_producto, $ids);
    }

    /**
     * Inserción completa por API backend y aserción de TODOS los campos directamente en PostgreSQL.
     */
    public function test_full_product_insertion_via_backend_api_and_postgresql_database_assertions(): void
    {
        Sanctum::actingAs($this->user);

        $marca = MarcaP::firstOrCreate(['nombre' => 'Marca Audit ' . rand(1000, 9999)]);
        $nombreProducto = 'Vestido de Gala Supremo ' . rand(10000, 99999);

        // 1. Enviar payload completo con todos los campos validados al endpoint POST
        $response = $this->postJson('/api/admin/productos', [
            'id_categoria'         => $this->categoria->id_categoria,
            'id_marca'             => $marca->id_marca,
            'nombre_p'             => $nombreProducto,
            'descripcion'          => 'Vestido de alta costura con pedreria fina importada y forro de seda.',
            'tipo_manejo'          => 'stock',
            'permite_alquiler'     => true,
            'precio_compra'        => 85.50,
            'precio_venta_base'    => 280.00,
            'precio_alquiler_base' => 95.00,
            'stock_minimo'         => 3,
            'activo'               => true,
            'foto_frente'          => UploadedFile::fake()->image('frente.jpg', 600, 800),
            'foto_atras'           => UploadedFile::fake()->image('atras.jpg', 600, 800),
            'foto_costado'         => UploadedFile::fake()->image('costado.jpg', 600, 800),
            'foto_detalle'         => UploadedFile::fake()->image('detalle.jpg', 600, 800),
        ]);

        $response->assertStatus(201);
        $productoId = $response->json('data.id');
        $this->assertNotNull($productoId);

        // 2. Aserción directa e inequívoca de CADA CAMPO en la tabla 'productos' en PostgreSQL
        $this->assertDatabaseHas('productos', [
            'id_producto'          => $productoId,
            'id_categoria'         => $this->categoria->id_categoria,
            'id_marca'             => $marca->id_marca,
            'nombre_p'             => $nombreProducto,
            'descripcion'          => 'Vestido de alta costura con pedreria fina importada y forro de seda.',
            'tipo_manejo'          => 'stock',
            'permite_alquiler'     => true,
            'precio_compra'        => 85.50,
            'precio_venta_base'    => 280.00,
            'precio_alquiler_base' => 95.00,
            'stock_minimo'         => 3,
            'activo'               => true,
            'creado_por'           => $this->user->id_usuario,
            'actualizado_por'      => $this->user->id_usuario,
        ]);

        // 3. Verificar generación automática del código de barras Code128 con formato P + 12 dígitos (13 caracteres)
        $productoDb = Producto::find($productoId);
        $this->assertNotNull($productoDb);
        $this->assertMatchesRegularExpression('/^P\d{12}$/', $productoDb->codigo_barras);

        // 4. Verificar que se registraron las 4 fotos en la tabla 'fotos_producto'
        $this->assertDatabaseHas('fotos_producto', [
            'id_producto' => $productoId,
            'tipo_foto'   => 'frente',
            'es_principal'=> true,
        ]);
        $this->assertDatabaseHas('fotos_producto', [
            'id_producto' => $productoId,
            'tipo_foto'   => 'atras',
            'es_principal'=> false,
        ]);
        $this->assertDatabaseHas('fotos_producto', [
            'id_producto' => $productoId,
            'tipo_foto'   => 'costado',
            'es_principal'=> false,
        ]);
        $this->assertDatabaseHas('fotos_producto', [
            'id_producto' => $productoId,
            'tipo_foto'   => 'detalle',
            'es_principal'=> false,
        ]);

        // 5. Probar inserción completa para 'pieza_unica' con alquiler y verificar en PostgreSQL
        $nombrePieza = 'Traje Ceremonial Unico ' . rand(10000, 99999);
        $responsePieza = $this->postJson('/api/admin/productos', [
            'id_categoria'         => $this->categoria->id_categoria,
            'id_marca'             => $marca->id_marca,
            'nombre_p'             => $nombrePieza,
            'descripcion'          => 'Traje ceremonial de edicion limitada hecho a medida.',
            'tipo_manejo'          => 'pieza_unica',
            'permite_alquiler'     => true,
            'precio_compra'        => 120.00,
            'precio_venta_base'    => 450.00,
            'precio_alquiler_base' => 150.00,
            'activo'               => true,
            'foto_frente'          => UploadedFile::fake()->image('frente_pieza.jpg', 600, 800),
        ]);

        $responsePieza->assertStatus(201);
        $piezaId = $responsePieza->json('data.id');

        $this->assertDatabaseHas('productos', [
            'id_producto'          => $piezaId,
            'nombre_p'             => $nombrePieza,
            'tipo_manejo'          => 'pieza_unica',
            'permite_alquiler'     => true,
            'stock_minimo'         => null, // Para pieza_unica stock_minimo DEBE ser null
            'precio_compra'        => 120.00,
            'precio_venta_base'    => 450.00,
            'precio_alquiler_base' => 150.00,
            'activo'               => true,
        ]);

        // 6. Inserción de Variante para el producto 'stock' vía POST /api/admin/variantes
        $talla = \App\Models\Talla::firstOrCreate(['tipo_talla' => 'superior', 'valor' => 'M']);
        $color = \App\Models\Color::firstOrCreate(['nombre' => 'Rojo Carmesi ' . rand(100, 999)], ['hex' => '#FF0033']);

        $this->assertTrue($this->user->can('create', \App\Models\VarianteProducto::class));

        $responseVariante = $this->postJson('/api/admin/variantes', [
            'id_producto'  => $productoId,
            'id_talla'     => $talla->id_talla,
            'id_color'     => $color->id_color,
            'stock_actual' => 15,
            'precio_venta' => 280.00,
        ]);

        $responseVariante->assertStatus(201);
        $varianteId = $responseVariante->json('data.id');

        $this->assertDatabaseHas('variantes_producto', [
            'id_variante'  => $varianteId,
            'id_producto'  => $productoId,
            'id_talla'     => $talla->id_talla,
            'id_color'     => $color->id_color,
            'stock_actual' => 15,
            'precio_venta' => 280.00,
            'activo'       => true,
        ]);

        $responsePiezaDetalle = $this->postJson('/api/admin/piezas', [
            'id_producto'     => $piezaId,
            'id_talla'        => $talla->id_talla,
            'id_color'        => $color->id_color,
            'precio_venta'    => 450.00,
            'precio_alquiler' => 150.00,
            'notas'           => 'Pieza exclusiva con etiqueta plateada.',
        ]);
        $responsePiezaDetalle->assertStatus(201);
        $piezaDetalleId = $responsePiezaDetalle->json('data.id');

        $this->assertDatabaseHas('piezas_unicas', [
            'id_pieza'        => $piezaDetalleId,
            'id_producto'     => $piezaId,
            'id_talla'        => $talla->id_talla,
            'id_color'        => $color->id_color,
            'estado'          => 'disponible',
            'precio_venta'    => 450.00,
            'precio_alquiler' => 150.00,
            'notas'           => 'Pieza exclusiva con etiqueta plateada.',
        ]);
    }

    public function test_can_delete_secondary_photo_when_updating_product(): void
    {
        Sanctum::actingAs($this->user);

        $fotoFrente = UploadedFile::fake()->image('frente.jpg');
        $fotoAtras = UploadedFile::fake()->image('atras.jpg');

        $resCreate = $this->postJson('/api/admin/productos', [
            'id_categoria'      => $this->categoria->id_categoria,
            'nombre_p'          => 'Producto Con Foto Atras ' . rand(1000, 9999),
            'tipo_manejo'        => 'stock',
            'stock_minimo'      => 2,
            'precio_venta_base' => 200.00,
            'foto_frente'       => $fotoFrente,
            'foto_atras'        => $fotoAtras,
        ]);

        $resCreate->assertStatus(201);
        $productId = $resCreate->json('data.id');

        $this->assertDatabaseHas('fotos_producto', [
            'id_producto' => $productId,
            'tipo_foto'   => 'atras',
        ]);

        // Actualizar el producto eliminando la foto de atrás
        $resUpdate = $this->putJson("/api/admin/productos/{$productId}", [
            'nombre_p'             => 'Producto Con Foto Atras Editado',
            'precio_venta_base'    => 200.00,
            'eliminar_foto_atras'  => true,
        ]);

        $resUpdate->assertStatus(200);

        $this->assertDatabaseMissing('fotos_producto', [
            'id_producto' => $productId,
            'tipo_foto'   => 'atras',
        ]);
    }

    public function test_transition_from_pieza_unica_to_stock_creates_variants_atomically(): void
    {
        Sanctum::actingAs($this->user);

        // 1. Crear producto como pieza única
        $fotoFrente = UploadedFile::fake()->image('frente.jpg');
        $resCreate = $this->postJson('/api/admin/productos', [
            'id_categoria'      => $this->categoria->id_categoria,
            'nombre_p'          => 'Vestido Unico Transicion ' . rand(1000, 9999),
            'tipo_manejo'       => 'pieza_unica',
            'precio_venta_base' => 120.00,
            'foto_frente'       => $fotoFrente,
        ]);
        $resCreate->assertStatus(201);
        $productId = $resCreate->json('data.id');

        // Crear una pieza única disponible
        $producto = \App\Models\Producto::find($productId);
        $pieza = $producto->piezasUnicas()->create([
            'codigo_barra'    => 'PZ-TRANS-' . rand(100, 999),
            'estado'          => 'disponible',
            'precio_venta'    => 120.00,
            'permite_alquiler'=> false,
        ]);

        // Crear 2 colores y 1 talla
        $color1 = \App\Models\Color::firstOrCreate(['nombre' => 'Blanco ' . rand(100, 999)], ['codigo_hex' => '#FFFFFF']);
        $color2 = \App\Models\Color::firstOrCreate(['nombre' => 'Negro ' . rand(100, 999)], ['codigo_hex' => '#000000']);
        $talla1 = \App\Models\Talla::firstOrCreate(['valor' => 'M ' . rand(100, 999)], ['tipo_talla' => 'superior']);

        // 2. Actualizar a stock con 2 variantes atómicamente, cada una con stock 1
        $resUpdate = $this->putJson("/api/admin/productos/{$productId}", [
            'tipo_manejo'       => 'stock',
            'stock_minimo'      => 2,
            'precio_venta_base' => 120.00,
            'variantes'         => [
                [
                    'id_talla'     => $talla1->id_talla,
                    'id_color'     => $color1->id_color,
                    'stock_actual' => 1,
                    'activo'       => true,
                ],
                [
                    'id_talla'     => $talla1->id_talla,
                    'id_color'     => $color2->id_color,
                    'stock_actual' => 1,
                    'activo'       => true,
                ],
            ],
        ]);

        $resUpdate->assertStatus(200);

        // 3. Verificar que la pieza anterior fue dada de baja
        $this->assertDatabaseHas('piezas_unicas', [
            'id_pieza' => $pieza->id_pieza,
            'estado'   => 'baja',
        ]);

        // 4. Verificar que ambas variantes fueron creadas con stock 1
        $this->assertDatabaseHas('variantes_producto', [
            'id_producto'  => $productId,
            'id_color'     => $color1->id_color,
            'id_talla'     => $talla1->id_talla,
            'stock_actual' => 1,
            'activo'       => true,
        ]);
        $this->assertDatabaseHas('variantes_producto', [
            'id_producto'  => $productId,
            'id_color'     => $color2->id_color,
            'id_talla'     => $talla1->id_talla,
            'stock_actual' => 1,
            'activo'       => true,
        ]);

        // 5. Verificar que el total de stock en la respuesta es exactamente 2
        $this->assertEquals(2, $resUpdate->json('data.stock_total'));
        $this->assertEquals('stock', $resUpdate->json('data.tipo_manejo'));
    }
}
