<?php

namespace App\Http\Requests\Inventario;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;


class UpdateInventarioRequest extends FormRequest
{
    /**
     * La autorización real se maneja vía middleware check_permission en las rutas.
     */
    public function authorize(): bool
    {
        return true;
    }
    protected function prepareForValidation(): void
    {
        if ($this->filled('nombre')) {
            $this->merge(['nombre' => trim($this->nombre)]);
        }

        if ($this->has('foto') && is_string($this->input('foto'))) {
            $trimmed = trim($this->input('foto'));
            if ($trimmed === '' || $trimmed === 'null' || $trimmed === 'undefined') {
                $this->merge(['foto' => null]);
            }
        }
    }

    /**
     * Get the validation rules that apply to the request.
     * Usamos 'sometimes' para permitir actualizaciones parciales.
     */
    public function rules(): array
    {
        return [
            'nombre' => [
                'sometimes',
                'string',
                'min:2',
                'max:80',
                Rule::unique('inventarios', 'nombre')->ignore($this->route('inventario')?->id_inventario ?? $this->route('inventario'), 'id_inventario'),
            ],
            'descripcion' => [
                'sometimes',
                'nullable',
                'string',
                'max:200',
            ],
            'foto' => [
                'sometimes',
                'nullable',
            ],
            'activo' => [
                'sometimes',
                'boolean',
            ],
        ];
    }

    /**
     * Validación personalizada para el campo foto (acepta tanto UploadedFile como URL/ruta válida).
     */
    public function withValidator(\Illuminate\Validation\Validator $validator): void
    {
        $validator->after(function ($validator) {
            $foto = $this->file('foto') ?? $this->input('foto');
            
            // Si viene envuelto en un array (ej. FormData o payload indexado), extraer el primer elemento
            if (is_array($foto)) {
                $foto = reset($foto);
            }

            if ($foto === null || $foto === '' || $foto === 'null' || $foto === 'undefined' || $foto === false) {
                return;
            }

            if ($foto instanceof \Illuminate\Http\UploadedFile) {
                if (!$foto->isValid()) {
                    $validator->errors()->add('foto', 'El archivo de imagen no es válido o está dañado.');
                    return;
                }
                $allowedExts = ['jpeg', 'png', 'jpg', 'webp', 'heic', 'heif', 'bmp', 'gif', 'svg'];
                $allowedMimes = [
                    'image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'image/x-webp',
                    'image/heic', 'image/heif', 'image/bmp', 'image/gif', 'image/svg+xml',
                    'application/octet-stream'
                ];
                
                $mime = $foto->getMimeType();
                $clientMime = $foto->getClientMimeType();
                $ext = strtolower($foto->getClientOriginalExtension());

                $isValid = in_array($mime, $allowedMimes, true) || in_array($clientMime, $allowedMimes, true) || in_array($ext, $allowedExts, true);

                if (!$isValid) {
                    $validator->errors()->add('foto', 'La foto debe ser un archivo de imagen válido (JPEG, PNG, JPG, WEBP, HEIC).');
                    return;
                }
                if ($foto->getSize() > 15 * 1024 * 1024) {
                    $validator->errors()->add('foto', 'La foto no debe superar los 15MB.');
                    return;
                }
                return;
            }

            if (is_string($foto)) {
                if (\App\Helpers\ImageValidationHelper::isTestOrInvalidAsset($foto)) {
                    $validator->errors()->add('foto', 'La foto no puede ser una imagen de prueba o placeholder genérico.');
                }
                return;
            }

            // Si es un objeto de archivo genérico
            if (is_object($foto) && method_exists($foto, 'isValid')) {
                return;
            }

            $validator->errors()->add('foto', 'La foto debe ser una URL válida o un archivo de imagen.');
        });
    }

    /**
     * Nombres personalizados de atributos para mensajes de validación.
     */
    public function attributes(): array
    {
        return [
            'nombre'      => 'nombre del inventario',
            'descripcion' => 'descripción',
            'foto'        => 'URL de foto',
            'activo'      => 'estado activo',
        ];
    }

    /**
     * Mensajes de error personalizados.
     */
    public function messages(): array
    {
        return [
            'nombre.unique' => 'Ya existe otro inventario con este nombre.',
            'foto.url'      => 'La :attribute debe ser una URL válida.',
        ];
    }
}
