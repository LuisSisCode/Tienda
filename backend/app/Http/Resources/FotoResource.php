<?php

namespace App\Http\Resources;

use App\Helpers\ImageValidationHelper;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FotoResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id_foto' => $this->id_foto,
            'url' => ImageValidationHelper::formatPhotoUrl($this->url),
            'tipo_foto' => $this->tipo_foto,
            'es_principal' => $this->es_principal,
            'orden' => $this->orden,
        ];
    }
}

