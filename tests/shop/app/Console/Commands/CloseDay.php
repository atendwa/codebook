<?php

namespace App\Console\Commands;

use App\Events\DayClosed;
use Illuminate\Console\Command;

class CloseDay extends Command
{
    protected $signature = 'shop:close-day {--date= : the day to close}';

    protected $description = 'Close the till and announce the totals';

    public function handle(): int
    {
        event(new DayClosed($this->option('date') ?? today()->toDateString()));

        return self::SUCCESS;
    }
}
