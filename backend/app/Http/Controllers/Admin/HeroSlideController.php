<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\HeroSlide;
use App\Services\ImageOptimizerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class HeroSlideController extends Controller
{
    public function __construct(
        private readonly ImageOptimizerService $imageOptimizer
    ) {}

    /**
     * Listar todos los slides del Hero para el panel de administración.
     */
    public function index(): JsonResponse
    {
        $slides = HeroSlide::orderBy('orden', 'asc')
            ->orderBy('id_hero_slide', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $slides,
        ]);
    }

    /**
     * Crear un nuevo slide del Hero.
     */
    public function store(Request $request): JsonResponse
    {
        if ($request->hasFile('imagen')) {
            $f = $request->file('imagen');
            Log::info("HeroSlide store file: " . $f->getClientOriginalName() . " | size: " . $f->getSize() . " | isValid: " . ($f->isValid() ? 'YES' : 'NO') . " | error: " . $f->getError() . " (" . $f->getErrorMessage() . ")");
        } else {
            Log::info("HeroSlide store - no file 'imagen'. All inputs: " . json_encode($request->except(['_token'])));
        }

        $request->validate([
            'imagen' => 'required|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'posicion' => 'nullable|string|in:izquierda,derecha',
            'titulo' => 'nullable|string|max:150',
            'subtitulo' => 'nullable|string|max:255',
            'orden' => 'nullable|integer|min:1',
            'activo' => 'nullable|boolean',
        ]);

        try {
            $posicion = $request->input('posicion', 'izquierda');
            $urlImagen = $this->imageOptimizer->subirImagenHero($request->file('imagen'), $posicion);

            $slide = HeroSlide::create([
                'imagen' => $urlImagen,
                'posicion' => $posicion,
                'titulo' => $request->input('titulo'),
                'subtitulo' => $request->input('subtitulo'),
                'orden' => $request->input('orden', HeroSlide::max('orden') + 1),
                'activo' => $request->boolean('activo', true),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'Slide de Hero creado exitosamente.',
                'data' => $slide,
            ], 201);
        } catch (\Throwable $e) {
            Log::error("Error al crear HeroSlide: " . $e->getMessage());
            return response()->json([
                'status' => 'error',
                'message' => 'Error al guardar la imagen del banner: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Actualizar o reemplazar un slide existente.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $slide = HeroSlide::findOrFail($id);

        if ($request->hasFile('imagen')) {
            $f = $request->file('imagen');
            Log::info("HeroSlide update file: " . $f->getClientOriginalName() . " | size: " . $f->getSize() . " | isValid: " . ($f->isValid() ? 'YES' : 'NO') . " | error: " . $f->getError() . " (" . $f->getErrorMessage() . ")");
        } else {
            Log::info("HeroSlide update - no file 'imagen'. All inputs: " . json_encode($request->except(['_token'])));
        }

        $request->validate([
            'imagen' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'posicion' => 'nullable|string|in:izquierda,derecha',
            'titulo' => 'nullable|string|max:150',
            'subtitulo' => 'nullable|string|max:255',
            'orden' => 'nullable|integer|min:1',
            'activo' => 'nullable|boolean',
        ]);

        try {
            if ($request->hasFile('imagen')) {
                $posicion = $request->input('posicion', $slide->posicion ?: 'slide');
                $urlImagen = $this->imageOptimizer->subirImagenHero(
                    $request->file('imagen'),
                    $posicion,
                    $slide->imagen
                );
                $slide->imagen = $urlImagen;
            }

            if ($request->has('posicion')) {
                $slide->posicion = $request->input('posicion');
            }
            if ($request->has('titulo')) {
                $slide->titulo = $request->input('titulo');
            }
            if ($request->has('subtitulo')) {
                $slide->subtitulo = $request->input('subtitulo');
            }
            if ($request->has('orden')) {
                $slide->orden = $request->input('orden');
            }
            if ($request->has('activo')) {
                $slide->activo = $request->boolean('activo');
            }

            $slide->save();

            return response()->json([
                'status' => 'success',
                'message' => 'Slide de Hero actualizado exitosamente.',
                'data' => $slide,
            ]);
        } catch (\Throwable $e) {
            Log::error("Error al actualizar HeroSlide ID {$id}: " . $e->getMessage());
            return response()->json([
                'status' => 'error',
                'message' => 'Error al actualizar el slide: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Eliminar un slide del Hero.
     */
    public function destroy(int $id): JsonResponse
    {
        $slide = HeroSlide::findOrFail($id);

        try {
            if ($slide->imagen) {
                $this->imageOptimizer->eliminarArchivoPorUrl($slide->imagen);
            }
            $slide->delete();

            return response()->json([
                'status' => 'success',
                'message' => 'Slide de Hero eliminado exitosamente.',
            ]);
        } catch (\Throwable $e) {
            Log::error("Error al eliminar HeroSlide ID {$id}: " . $e->getMessage());
            return response()->json([
                'status' => 'error',
                'message' => 'Error al eliminar el slide.',
            ], 500);
        }
    }
}
