<?php

namespace App\Observers;

use App\Jobs\SendOrderToKitchen;
use App\Models\Order;

class OrderObserver
{
    public function updated(Order $order): void
    {
        if ($order->wasChanged('paid_at') && $order->isPaid()) {
            SendOrderToKitchen::dispatch($order);
        }
    }
}
