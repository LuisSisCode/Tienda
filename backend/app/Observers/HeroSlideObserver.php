<?php

namespace App\Observers;

use App\Models\HeroSlide;
use App\Services\NextRevalidateService;
use Illuminate\Support\Facades\Cache;

class HeroSlideObserver
{
    public function created(HeroSlide $slide): void
    {
        $this->invalidateContenidoCache();
    }

    public function updated(HeroSlide $slide): void
    {
        $this->invalidateContenidoCache();
    }

    public function deleted(HeroSlide $slide): void
    {
        $this->invalidateContenidoCache();
    }

    private function invalidateContenidoCache(): void
    {
        $version = (int) Cache::get('publico:contenido:version', 1);
        Cache::forever('publico:contenido:version', $version + 1);

        app(NextRevalidateService::class)->revalidate(['hero', 'inicio', 'home']);
    }
}
