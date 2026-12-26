<?php

declare(strict_types=1);

arch('no debug leftovers')->expect(['dd', 'dump', 'ray', 'var_dump'])->not->toBeUsed();

arch('failures are thrown on the failing condition')
    ->expect(['throw_unless', 'abort_unless'])
    ->not->toBeUsed();

arch('env() is only read in config files')->expect('env')->not->toBeUsedIn('Atendwa\Codebook');

arch('strict types everywhere')->expect('Atendwa\Codebook')->toUseStrictTypes();

arch('the package depends on nothing from an application')
    ->expect('Atendwa\Codebook')
    ->not->toUse(['App', 'Filament']);
