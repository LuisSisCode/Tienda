<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Notificacion;
use Illuminate\Http\Request;

class NotificacionController extends Controller
{
    /**
     * Lista notificaciones no descartadas con filtros opcionales.
     */
    public function index(Request $request)
    {
        try {
            $query = Notificacion::where('descartada', false);

            if ($request->has('categoria') && !empty($request->categoria)) {
                $query->where('categoria', $request->categoria);
            }

            if ($request->has('solo_no_leidas') && $request->boolean('solo_no_leidas')) {
                $query->where('leida', false);
            }

            $perPage = max(1, min((int) $request->get('per_page', 20), 100));

            $notificaciones = $query->orderBy('created_at', 'desc')
                ->paginate($perPage);

            return response()->json([
                'status' => 'success',
                'data' => $notificaciones->items(),
                'meta' => [
                    'current_page' => $notificaciones->currentPage(),
                    'last_page' => $notificaciones->lastPage(),
                    'per_page' => $notificaciones->perPage(),
                    'total' => $notificaciones->total(),
                ]
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Notificacion index error', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            return response()->json([
                'status' => 'success',
                'data' => [],
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => (int) $request->get('per_page', 20),
                    'total' => 0,
                ]
            ]);
        }
    }

    /**
     * Registra una nueva notificación.
     */
    public function store(Request $request)
    {
        try {
            $validated = $request->validate([
                'tipo' => 'required|string|max:50',
                'categoria' => 'required|string|max:50',
                'titulo' => 'required|string|max:255',
                'mensaje' => 'required|string',
                'link' => 'nullable|string|max:255',
                'meta' => 'nullable|array',
            ]);

            $notificacion = Notificacion::create([
                ...$validated,
                'usuario_id' => $request->user()?->id_usuario ?? $request->user()?->getKey(),
            ]);

            return response()->json([
                'status' => 'success',
                'data' => $notificacion,
                'message' => 'Notificación registrada con éxito.'
            ], 201);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Error al registrar notificación', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'status' => 'error',
                'message' => 'No se pudo guardar la notificación en la base de datos: ' . $e->getMessage()
            ], 422);
        }
    }

    /**
     * Marcar notificación como leída.
     */
    public function marcarLeida($id)
    {
        try {
            $notificacion = Notificacion::find($id);
            if ($notificacion) {
                $notificacion->update([
                    'leida' => true,
                    'fecha_leida' => now(),
                ]);
            }

            return response()->json([
                'status' => 'success',
                'data' => $notificacion,
            ]);
        } catch (\Throwable $e) {
            return response()->json(['status' => 'success']);
        }
    }

    /**
     * Marcar todas las notificaciones como leídas.
     */
    public function marcarTodasLeidas()
    {
        try {
            Notificacion::where('leida', false)->update([
                'leida' => true,
                'fecha_leida' => now(),
            ]);
        } catch (\Throwable $e) {
            // Manejo silencioso si la BD aún no cuenta con la tabla
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Todas las notificaciones fueron marcadas como leídas.'
        ]);
    }

    /**
     * Descartar notificación.
     */
    public function destroy($id)
    {
        try {
            $notificacion = Notificacion::find($id);
            if ($notificacion) {
                $notificacion->update(['descartada' => true]);
            }
        } catch (\Throwable $e) {
            // Manejo silencioso
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Notificación descartada.'
        ]);
    }
}
