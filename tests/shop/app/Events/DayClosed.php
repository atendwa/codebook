<?php

namespace App\Events;

class DayClosed
{
    public function __construct(public string $date) {}
}
