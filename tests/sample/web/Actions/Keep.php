<?php

namespace Web\Actions;

final class Keep
{
    public function __construct(private readonly Check $check) {}

    public function handle(string $value): bool
    {
        return $this->check->isValid($value) && self::twice($value);
    }

    private static function twice(string $value): bool
    {
        return true;
    }
}
