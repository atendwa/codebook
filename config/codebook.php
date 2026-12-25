<?php

declare(strict_types=1);

return [
    /*
     * The book is only ever shown in the local environment. Set this to false to hide it there as well.
     */
    'enabled' => env('CODEBOOK_ENABLED', true),

    /*
     * Where to read it: http://your-app.test/dev/codebook
     */
    'route' => env('CODEBOOK_ROUTE', 'dev/codebook'),

    /*
     * The folder with book.json, from the top of the project. When empty, the first of these that exists:
     * .codebook, docs/codebook, codebook.
     */
    'path' => env('CODEBOOK_PATH'),

    /*
     * The Node program, version 22 or newer. When empty, it is looked for in the usual places. A web server often cannot
     * see the Node in your home folder. Then set this, or run "php artisan codebook build" after a change.
     */
    'node' => env('CODEBOOK_NODE'),

    /*
     * What the "open in the editor" button does: phpstorm, vscode, cursor, zed, an address of your own with {file} and {line},
     * or empty for no button.
     */
    'editor' => env('CODEBOOK_EDITOR', 'phpstorm'),

    /*
     * Where the project is on your own computer, when the app runs in a container.
     */
    'project_path' => env('CODEBOOK_PROJECT_PATH'),

    /*
     * For an app that shows the books of several projects: the folder for the pages, instead of storage/framework/cache/codebook,
     * and the address of the link "All books".
     */
    'output' => null,
    'home' => null,
];
