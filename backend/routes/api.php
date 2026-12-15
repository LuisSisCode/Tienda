<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Load Admin Dashboard routes
Route::prefix('admin')->group(base_path('routes/admin.php'));

// Load Public Web catalog routes
Route::prefix('public')->group(base_path('routes/public.php'));

// Load Internal Microservice Data routes
Route::prefix('internal')->group(base_path('routes/internal.php'));