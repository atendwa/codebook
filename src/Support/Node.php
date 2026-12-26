<?php

declare(strict_types=1);

namespace Atendwa\Codebook\Support;

use Symfony\Component\Process\ExecutableFinder;

final class Node
{
    public static function path(): ?string
    {
        $chosen = Setting::text('node');

        if (filled($chosen)) {
            return is_executable($chosen) ? $chosen : null;
        }

        return (new ExecutableFinder)->find('node', null, [...self::nvm(), '/usr/local/bin', '/opt/homebrew/bin']);
    }

    /**
     * @return list<string>
     */
    private static function nvm(): array
    {
        $installed = (array) glob(getenv('HOME') . '/.nvm/versions/node/v*/bin');
        natsort($installed);

        return array_values(array_reverse(array_filter($installed, is_string(...))));
    }
}
