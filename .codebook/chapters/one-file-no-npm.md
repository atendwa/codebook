---
title: One file, no npm
summary: How a program with several packages is installed by Composer alone.
kind: decision
---

The engine is written with npm packages: a Markdown reader, Shiki, YAML. Whoever installs `atendwa/codebook` in a Laravel project should not need
any of that.

```codebook
show: bundle.mjs
focus: bundle: true
focus: copies
focus: banner
```

esbuild follows every `import` and writes one file, `build/codebook.mjs`. The parser cannot go into it, since it is WebAssembly, so its files are
copied beside it. The fonts are copied from npm too, so that no page asks Google for them.

> [!careful]
> `build/` is **committed**. For generated files that is unusual, but Composer installs what is in Git and runs no build. After a change
> in `engine/`, run `npm test`, which builds first, and commit both. Otherwise the change works for you and for nobody else.

`.gitattributes` is the other half. It leaves `engine/`, `tests/` and `package.json` out of what Composer downloads. The installed package holds
the result, not the workshop.

> [!laravel]
> The same reason why Filament ships its compiled JavaScript.

```quiz
ask: You correct a mistake in `engine/book.js`, and `php artisan codebook` in your project still makes it. Why?
right: The package runs `build/codebook.mjs`, which was not made again
wrong: The cache in `storage` still holds the old result
wrong: Composer must be told that the file changed
why: `engine/` is not even in the installed package. `npm run build` puts the change into the file that runs.
```
