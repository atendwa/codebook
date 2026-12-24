<?php

namespace App\Jobs;

use App\Models\Order;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class SendOrderToKitchen implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(private Order $order) {}

    public function handle(): void
    {
        $this->order->update(['sent_at' => now()]);
    }
}
