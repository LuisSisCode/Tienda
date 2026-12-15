<?php

namespace App\Models\Concerns;

trait HasCustomTimestamps
{
    /**
     * Boot the custom timestamps trait for the model.
     *
     * @return void
     */
    public static function bootHasCustomTimestamps()
    {
        static::creating(function ($model) {
            $createdCol = defined('static::CREATED_AT') ? static::CREATED_AT : 'creado_en';
            $updatedCol = defined('static::UPDATED_AT') ? static::UPDATED_AT : 'actualizado_en';

            if ($createdCol && is_null($model->{$createdCol})) {
                $model->{$createdCol} = now();
            }
            if ($updatedCol && is_null($model->{$updatedCol})) {
                $model->{$updatedCol} = now();
            }
        });

        static::updating(function ($model) {
            $updatedCol = defined('static::UPDATED_AT') ? static::UPDATED_AT : 'actualizado_en';
            if ($updatedCol) {
                $model->{$updatedCol} = now();
            }
        });
    }
}
