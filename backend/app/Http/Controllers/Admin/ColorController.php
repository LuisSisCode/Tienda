<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Color\StoreColorRequest;
use App\Models\Color;
use Illuminate\Http\JsonResponse;

class ColorController extends Controller
{
    public const CACHE_KEY = 'admin:colores:all';

    /**
     * Listar todos los colores del catálogo.
     * La autorización está cubierta por check_permission:Inventario,puede_ver en la ruta.
     */
    public function index(): JsonResponse
    {
        $colores = \Illuminate\Support\Facades\Cache::remember(self::CACHE_KEY, 3600, function () {
            return Color::orderBy('nombre', 'asc')
                ->get()
                ->map(fn ($c) => [
                    'id'         => $c->id_color,
                    'nombre'     => $c->nombre,
                    'codigo_hex' => $c->codigo_hex,
                ])
                ->values()
                ->all();
        });

        return response()->json($colores);
    }

    /**
     * Registrar un nuevo color en el catálogo o retornar el existente.
     * La autorización está cubierta por check_permission:Inventario,puede_crear en la ruta.
     */
    public function store(StoreColorRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $nombre = trim($validated['nombre']);
        $codigoHex = isset($validated['codigo_hex']) && !empty($validated['codigo_hex'])
            ? strtoupper(trim($validated['codigo_hex']))
            : null;

        // Buscar si ya existe un color con el mismo nombre (insensible a mayúsculas/minúsculas)
        $existingColor = Color::whereRaw('LOWER(nombre) = ?', [mb_strtolower($nombre)])->first();

        if ($existingColor) {
            if ($codigoHex && $existingColor->codigo_hex !== $codigoHex) {
                $existingColor->update(['codigo_hex' => $codigoHex]);
                \Illuminate\Support\Facades\Cache::forget(self::CACHE_KEY);
            }

            return response()->json([
                'success' => true,
                'message' => 'Color seleccionado del catálogo existente.',
                'data'    => [
                    'id'         => $existingColor->id_color,
                    'nombre'     => $existingColor->nombre,
                    'codigo_hex' => $existingColor->codigo_hex,
                ],
            ], 200);
        }

        $color = Color::create([
            'nombre'     => $nombre,
            'codigo_hex' => $codigoHex,
        ]);

        \Illuminate\Support\Facades\Cache::forget(self::CACHE_KEY);

        return response()->json([
            'success' => true,
            'message' => 'Color creado con éxito.',
            'data'    => [
                'id'         => $color->id_color,
                'nombre'     => $color->nombre,
                'codigo_hex' => $color->codigo_hex,
            ],
        ], 201);
    }
}
