<?php

use App\Console\Commands\CloseDay;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Schedule::command(CloseDay::class)->dailyAt('23:30')->withoutOverlapping();

Artisan::command('shop:open {till}', function (): void {})->purpose('Open one till');
