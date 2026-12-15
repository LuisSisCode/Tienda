<?php

namespace Tests\Feature\Public;

use App\Models\Coleccion;
use App\Models\HeroSlide;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class CatalogoPublicoApiTest extends TestCase
{
    /**
     * Test GET /api/public/catalogo responde correctamente 200 con estructura.
     */
    public function test_catalogo_index_responde_correctamente(): void
    {
        $response = $this->getJson('/api/public/catalogo');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    '*' => [
                        'id_producto',
                        'nombre_p',
                        'descripcion',
                        'tipo_manejo',
                        'categoria',
                        'inventario',
                        'precio_venta_base',
                        'permite_alquiler',
                        'precio_alquiler_base',
                        'foto_principal',
                        'creado_en',
                        'disponible',
                        'es_nuevo',
                    ]
                ]
            ]);

        $response->assertHeader('ETag');
        $response->assertHeader('Cache-Control', 'max-age=0, must-revalidate, public, s-maxage=300');
    }

    /**
     * Test de vulnerabilidad: enviar query params como array no causa crash 500 (TypeError).
     */
    public function test_catalogo_index_con_query_params_tipo_array_no_colapsa(): void
    {
        $response = $this->getJson('/api/public/catalogo?buscar[]=inyeccion&categoria[]=1&inventario[]=1');

        $response->assertStatus(422)
            ->assertJsonFragment(['success' => false]);
    }

    /**
     * Test: Solicitud SIN cabecera Accept: application/json devuelve 422 JSON en espanol y NO redirige 302 HTML.
     */
    public function test_catalogo_index_sin_header_accept_responde_json_422_en_espanol(): void
    {
        $response = $this->get('/api/public/catalogo?buscar[]=test', [
            'Accept' => '*/*'
        ]);

        $response->assertStatus(422)
            ->assertHeader('Content-Type', 'application/json')
            ->assertJson([
                'success' => false,
                'message' => 'Los parámetros de consulta proporcionados no son válidos.',
                'errors' => [
                    'buscar' => ['El campo buscar debe ser una cadena de texto.']
                ]
            ]);
    }

    /**
     * Test: GET /api/public/catalogo/{id} con ID no numérico devuelve 404 limpio y no excepción 500.
     */
    public function test_catalogo_show_con_id_no_numerico_devuelve_404(): void
    {
        $response = $this->getJson('/api/public/catalogo/abc_invalid_id');

        $response->assertStatus(404)
            ->assertJson([
                'success' => false,
                'message' => 'Producto no disponible o inexistente.',
            ]);
    }

    /**
     * Test: GET /api/public/catalogo/{id} con ID desbordado (out of range) devuelve 404 limpio.
     */
    public function test_catalogo_show_con_id_fuera_de_rango_devuelve_404(): void
    {
        $response = $this->getJson('/api/public/catalogo/999999999999999999999');

        $response->assertStatus(404)
            ->assertJson([
                'success' => false,
                'message' => 'Producto no disponible o inexistente.',
            ]);
    }

    /**
     * Test: GET /api/public/catalogo/{id}/relacionados con ID no válido devuelve 404 limpio.
     */
    public function test_catalogo_relacionados_con_id_invalido_devuelve_404(): void
    {
        $response = $this->getJson('/api/public/catalogo/inyeccion_sql_test/relacionados');

        $response->assertStatus(404)
            ->assertJson([
                'success' => false,
                'message' => 'Producto no disponible o inexistente.',
            ]);
    }

    /**
     * Test GET /api/public/categorias responde con la estructura de agrupacion esperada.
     */
    public function test_categorias_index_responde_con_estructura_agrupada(): void
    {
        $response = $this->getJson('/api/public/categorias');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    '*' => [
                        'id_inventario',
                        'nombre',
                        'foto',
                        'descripcion',
                        'categorias' => [
                            '*' => [
                                'id_categoria',
                                'nombre',
                                'total_productos',
                            ]
                        ]
                    ]
                ]
            ]);
    }

    /**
     * Test GET /api/public/novedades responde correctamente.
     */
    public function test_novedades_index_responde_con_limite(): void
    {
        $response = $this->getJson('/api/public/novedades?limite=4');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data'
            ]);
    }

    /**
     * Test GET /api/public/configuracion responde con claves permitidas.
     */
    public function test_configuracion_publica_responde_correctamente(): void
    {
        $response = $this->getJson('/api/public/configuracion');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data'
            ]);
    }

    /**
     * Test GET /api/public/hero responde 200 con estructura unificada y status 'success'.
     */
    public function test_hero_publico_responde_correctamente_con_estructura(): void
    {
        $response = $this->getJson('/api/public/hero');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'status'  => 'success',
            ])
            ->assertJsonStructure([
                'success',
                'status',
                'data',
            ]);
    }

    /**
     * Test GET /api/public/colecciones responde 200 con estructura unificada y status 'success'.
     */
    public function test_colecciones_publico_responde_correctamente_con_estructura(): void
    {
        $response = $this->getJson('/api/public/colecciones');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'status'  => 'success',
            ])
            ->assertJsonStructure([
                'success',
                'status',
                'data',
            ]);
    }

    /**
     * Test: Los Observers de HeroSlide y Coleccion invalidan la versión de caché publico:contenido:version.
     */
    public function test_contenido_observers_incrementan_version_de_cache(): void
    {
        Cache::forever('publico:contenido:version', 10);

        // Disparar evento de creación en HeroSlide
        $slide = HeroSlide::create([
            'titulo' => 'Slide Test Audit',
            'imagen' => '/storage/contenido/hero/test.webp',
            'posicion' => 'izquierda',
            'orden' => 99,
            'activo' => true,
        ]);

        $this->assertEquals(11, Cache::get('publico:contenido:version'));

        // Disparar evento de actualización en Coleccion
        $coleccion = Coleccion::create([
            'titulo' => 'Colección Test Audit',
            'orden' => 99,
            'activo' => true,
        ]);

        $this->assertEquals(12, Cache::get('publico:contenido:version'));

        // Limpiar registros de prueba
        $slide->delete();
        $coleccion->delete();
    }
}
