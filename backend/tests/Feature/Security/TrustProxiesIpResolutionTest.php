<?php

namespace Tests\Feature\Security;

use Tests\TestCase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Symfony\Component\HttpFoundation\Response;

class TrustProxiesIpResolutionTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Ruta de prueba efímera registrada únicamente en el entorno de testing
        Route::get('/_test/client-ip', function (Request $request) {
            return response()->json([
                'resolved_ip' => $request->ip(),
            ]);
        });
    }

    /**
     * Verifica que cuando la petición proviene de un proxy confiable (ej. 127.0.0.1 o rangos privados),
     * Laravel resuelva la IP real del cliente desde la cabecera X-Forwarded-For dentro del ciclo de la petición.
     */
    public function test_client_ip_is_resolved_correctly_from_trusted_proxy_header(): void
    {
        $clientIp = '203.0.113.195';

        // Simular petición HTTP entrante desde un reverse proxy confiable (127.0.0.1)
        $response = $this->withServerVariables([
            'REMOTE_ADDR'          => '127.0.0.1',
            'HTTP_X_FORWARDED_FOR' => $clientIp,
        ])->getJson('/_test/client-ip');

        // Validar directamente la IP resuelta dentro del payload de respuesta del request
        $response->assertStatus(Response::HTTP_OK)
            ->assertExactJson([
                'resolved_ip' => $clientIp,
            ]);
    }
}
