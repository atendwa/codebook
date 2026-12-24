<?php

namespace App\Listeners;

use App\Events\DayClosed;
use Illuminate\Contracts\Queue\ShouldQueue;

/** Mails the totals of the day to the manager. */
class MailDailyTotals implements ShouldQueue
{
    public function handle(DayClosed $event): void {}
}
