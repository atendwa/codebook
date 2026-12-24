<?php

namespace Web\Actions;

final class Check
{
    public function isValid(string $value): bool
    {
        return $value !== '';
    }
}
