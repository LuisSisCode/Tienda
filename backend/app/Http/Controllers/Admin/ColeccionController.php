<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Coleccion;
use App\Services\ImageOptimizerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ColeccionController extends Controller
{
    public function __construct(
        private readonly ImageOptimizerService $imageOptimizer
    ) {}

    /**
     * Listar todas las colecciones para administración.
     */
    public function index(): JsonResponse
    {
        $colecciones = Coleccion::orderBy('orden', 'asc')
            ->orderBy('id_coleccion', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $colecciones,
        ]);
    }

    /**
     * Crear una nueva colección.
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'titulo' => 'required|string|max:150',
            'subtitulo' => 'nullable|string|max:255',
            'texto_script' => 'nullable|string|max:100',
            'imagen' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'categoria_slug' => 'nullable|string|max:100',
            'enlace_url' => 'nullable|string|max:255',
            'mostrar_carrusel' => 'nullable|boolean',
            'orden' => 'nullable|integer|min:1',
            'activo' => 'nullable|boolean',
            'foto_1' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'foto_2' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'foto_3' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'foto_4' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
        ]);

        try {
            $titulo = $request->input('titulo');
            $urlImagen = null;
            if ($request->hasFile('imagen')) {
                $urlImagen = $this->imageOptimizer->subirImagenColeccion(
                    $request->file('imagen'),
                    $titulo
                );
            }

            $fotos = [];
            for ($i = 1; $i <= 4; $i++) {
                $nombre = $request->input("foto_{$i}_nombre");
                $subtitulo = $request->input("foto_{$i}_subtitulo");

                if ($request->hasFile("foto_{$i}")) {
                    $url = $this->imageOptimizer->subirImagenColeccion(
                        $request->file("foto_{$i}"),
                        "{$titulo}_slot_{$i}"
                    );
                    $fotos[] = [
                        'url' => $url,
                        'nombre' => $nombre ?: null,
                        'subtitulo' => $subtitulo ?: null,
                    ];
                }
            }

            $coleccion = Coleccion::create([
                'titulo' => $titulo,
                'subtitulo' => $request->input('subtitulo'),
                'texto_script' => $request->input('texto_script', 'Edición Especial'),
                'imagen' => $urlImagen,
                'fotos' => count($fotos) > 0 ? $fotos : null,
                'categoria_slug' => $request->input('categoria_slug'),
                'enlace_url' => $request->input('enlace_url'),
                'mostrar_carrusel' => $request->boolean('mostrar_carrusel', true),
                'orden' => $request->input('orden', (Coleccion::max('orden') ?? 0) + 1),
                'activo' => $request->boolean('activo', true),
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'Colección creada exitosamente.',
                'data' => $coleccion,
            ], 201);
        } catch (\Throwable $e) {
            Log::error("Error al crear Colección: " . $e->getMessage());
            return response()->json([
                'status' => 'error',
                'message' => 'Error al guardar la colección: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Actualizar una colección.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $coleccion = Coleccion::findOrFail($id);

        $request->validate([
            'titulo' => 'required|string|max:150',
            'subtitulo' => 'nullable|string|max:255',
            'texto_script' => 'nullable|string|max:100',
            'imagen' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'categoria_slug' => 'nullable|string|max:100',
            'enlace_url' => 'nullable|string|max:255',
            'mostrar_carrusel' => 'nullable|boolean',
            'orden' => 'nullable|integer|min:1',
            'activo' => 'nullable|boolean',
            'foto_1' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'foto_2' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'foto_3' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
            'foto_4' => 'nullable|image|mimes:jpeg,png,jpg,webp,avif,jfif,bmp|max:20480',
        ]);

        try {
            $titulo = $request->input('titulo');

            if ($request->hasFile('imagen')) {
                $urlImagen = $this->imageOptimizer->subirImagenColeccion(
                    $request->file('imagen'),
                    $titulo,
                    $coleccion->imagen
                );
                $coleccion->imagen = $urlImagen;
            }

            // Gestionar array de fotos con nombre y subtítulo
            $fotosExistentes = is_array($coleccion->fotos) ? $coleccion->fotos : [];
            $fotosActualizadas = [];

            for ($i = 1; $i <= 4; $i++) {
                $index = $i - 1;
                $itemPrevio = $fotosExistentes[$index] ?? null;
                $urlPrevia = is_array($itemPrevio) ? ($itemPrevio['url'] ?? null) : $itemPrevio;
                $nombre = $request->input("foto_{$i}_nombre");
                $subtitulo = $request->input("foto_{$i}_subtitulo");

                if ($request->hasFile("foto_{$i}")) {
                    $nuevaUrl = $this->imageOptimizer->subirImagenColeccion(
                        $request->file("foto_{$i}"),
                        "{$titulo}_slot_{$i}",
                        $urlPrevia
                    );
                    $fotosActualizadas[$index] = [
                        'url' => $nuevaUrl,
                        'nombre' => $nombre ?: null,
                        'subtitulo' => $subtitulo ?: null,
                    ];
                } elseif ($request->boolean("foto_{$i}_eliminar")) {
                    if ($urlPrevia) {
                        $this->imageOptimizer->eliminarArchivoPorUrl($urlPrevia);
                    }
                } elseif ($request->filled("foto_{$i}") || $urlPrevia) {
                    $urlFinal = $request->input("foto_{$i}") ?: $urlPrevia;
                    $fotosActualizadas[$index] = [
                        'url' => $urlFinal,
                        'nombre' => $nombre !== null ? $nombre : (is_array($itemPrevio) ? ($itemPrevio['nombre'] ?? null) : null),
                        'subtitulo' => $subtitulo !== null ? $subtitulo : (is_array($itemPrevio) ? ($itemPrevio['subtitulo'] ?? null) : null),
                    ];
                }
            }

            // Re-indexar y guardar
            $coleccion->fotos = count($fotosActualizadas) > 0 ? array_values($fotosActualizadas) : null;
            $coleccion->titulo = $titulo;
            $coleccion->subtitulo = $request->input('subtitulo');
            $coleccion->texto_script = $request->input('texto_script', 'Edición Especial');
            $coleccion->categoria_slug = $request->input('categoria_slug');
            $coleccion->enlace_url = $request->input('enlace_url');
            
            if ($request->has('mostrar_carrusel')) {
                $coleccion->mostrar_carrusel = $request->boolean('mostrar_carrusel');
            }
            if ($request->has('orden')) {
                $coleccion->orden = $request->input('orden');
            }
            if ($request->has('activo')) {
                $coleccion->activo = $request->boolean('activo');
            }

            $coleccion->save();

            return response()->json([
                'status' => 'success',
                'message' => 'Colección actualizada exitosamente.',
                'data' => $coleccion,
            ]);
        } catch (\Throwable $e) {
            Log::error("Error al actualizar Colección ID {$id}: " . $e->getMessage());
            return response()->json([
                'status' => 'error',
                'message' => 'Error al actualizar la colección: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Reordenar colecciones.
     */
    public function reordenar(Request $request): JsonResponse
    {
        $request->validate([
            'orden' => 'required|array',
            'orden.*.id' => 'required|integer|exists:colecciones,id_coleccion',
            'orden.*.orden' => 'required|integer',
        ]);

        try {
            DB::transaction(function () use ($request) {
                foreach ($request->input('orden') as $item) {
                    Coleccion::where('id_coleccion', $item['id'])
                        ->update(['orden' => $item['orden']]);
                }
            });

            $version = (int) \Illuminate\Support\Facades\Cache::get('publico:contenido:version', 1);
            \Illuminate\Support\Facades\Cache::forever('publico:contenido:version', $version + 1);
            app(\App\Services\NextRevalidateService::class)->revalidate(['colecciones', 'inicio', 'home']);

            return response()->json([
                'status' => 'success',
                'message' => 'Orden de colecciones actualizado exitosamente.',
            ]);
        } catch (\Throwable $e) {
            Log::error("Error al reordenar colecciones: " . $e->getMessage());
            return response()->json([
                'status' => 'error',
                'message' => 'No se pudo actualizar el orden.',
            ], 500);
        }
    }

    /**
     * Eliminar una colección.
     */
    public function destroy(int $id): JsonResponse
    {
        $coleccion = Coleccion::findOrFail($id);

        try {
            if ($coleccion->imagen) {
                $this->imageOptimizer->eliminarArchivoPorUrl($coleccion->imagen);
            }
            $coleccion->delete();

            return response()->json([
                'status' => 'success',
                'message' => 'Colección eliminada exitosamente.',
            ]);
        } catch (\Throwable $e) {
            Log::error("Error al eliminar Colección ID {$id}: " . $e->getMessage());
            return response()->json([
                'status' => 'error',
                'message' => 'Error al eliminar la colección.',
            ], 500);
        }
    }
}
