<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\Coleccion;
use App\Models\HeroSlide;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class ContenidoWebController extends Controller
{
    public const CACHE_TTL = 86400; // 24 horas (invalidación atómica vía HeroSlideObserver y ColeccionObserver)

    /**
     * Devuelve los slides activos del Hero para la home pública con caché de alta velocidad.
     */
    public function getHeroSlides(): JsonResponse
    {
        try {
            $version = Cache::get('publico:contenido:version', 1);
            $cacheKey = 'publico:contenido:v' . $version . ':hero_slides';

            $slides = Cache::remember($cacheKey, self::CACHE_TTL, function () {
                return HeroSlide::where('activo', true)
                    ->orderBy('orden', 'asc')
                    ->orderBy('id_hero_slide', 'asc')
                    ->get()
                    ->toArray();
            });

            return response()->json([
                'success' => true,
                'status'  => 'success',
                'data'    => $slides,
            ]);
        } catch (\Throwable $e) {
            Log::error('Error en ContenidoWebController@getHeroSlides: ' . $e->getMessage(), [
                'exception' => $e,
            ]);

            if (config('app.debug')) {
                throw $e;
            }

            return response()->json([
                'success' => false,
                'status'  => 'error',
                'message' => 'Servicio de portada temporalmente no disponible.',
                'data'    => [],
            ], 500);
        }
    }

    /**
     * Devuelve las colecciones activas para la home pública con caché de alta velocidad.
     */
    public function getColecciones(): JsonResponse
    {
        try {
            $version = Cache::get('publico:contenido:version', 1);
            $cacheKey = 'publico:contenido:v' . $version . ':colecciones';

            $colecciones = Cache::remember($cacheKey, self::CACHE_TTL, function () {
                return Coleccion::where('activo', true)
                    ->orderBy('orden', 'asc')
                    ->orderBy('id_coleccion', 'asc')
                    ->get()
                    ->toArray();
            });

            return response()->json([
                'success' => true,
                'status'  => 'success',
                'data'    => $colecciones,
            ]);
        } catch (\Throwable $e) {
            Log::error('Error en ContenidoWebController@getColecciones: ' . $e->getMessage(), [
                'exception' => $e,
            ]);

            if (config('app.debug')) {
                throw $e;
            }

            return response()->json([
                'success' => false,
                'status'  => 'error',
                'message' => 'Servicio de colecciones temporalmente no disponible.',
                'data'    => [],
            ], 500);
        }
    }
}
