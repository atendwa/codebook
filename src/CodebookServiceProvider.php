<?php

declare(strict_types=1);

namespace Atendwa\Codebook;

use Atendwa\Codebook\Console\CodebookCommand;
use Atendwa\Codebook\Http\ShowBook;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class CodebookServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Elsewhere a request does no work for this package at all.
        if ($this->app->isLocal() || $this->app->runningInConsole()) {
            $this->mergeConfigFrom(__DIR__ . '/../config/codebook.php', 'codebook');
        }
    }

    public function boot(): void
    {
        if ($this->app->runningInConsole()) {
            $this->commands([CodebookCommand::class]);
            $this->publishes([__DIR__ . '/../config/codebook.php' => config_path('codebook.php')], 'codebook-config');
            $this->publishes([__DIR__ . '/../skills' => base_path('.claude/skills')], 'codebook-skills');
        }

        if (ShowBook::isAllowed()) {
            Route::get(config()->string('codebook.route') . '/{page?}', ShowBook::class)->where('page', '.*')->name('codebook');
        }
    }
}
