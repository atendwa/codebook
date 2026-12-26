<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Support;

final class Setting
{
    public static function text(string $key): ?string
    {
        $value = config("codebook.{$key}");

        return is_string($value) && filled($value) ? $value : null;
    }
}
