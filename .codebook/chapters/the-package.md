---
title: The Laravel package
summary: A route that is not there in production, and a second program started with care.
kind: feature
needs: [from-request-to-page]
---

## Nothing outside local

```codebook
show: src/CodebookServiceProvider.php#CodebookServiceProvider
focus: isLocal() || $this->app->runningInConsole()
focus: ShowBook::isAllowed()
```

Outside the local environment, a request finds no settings and no route. In local, it registers one route and nothing more. The book is
searched only when somebody opens the page.

`ShowBook.__invoke` checks the environment **again**. Routes can be cached on a local computer and copied to a server, and then the
provider is not asked.

## Old, or still good?

```codebook
show: src/Support/Stamp.php#Stamp
focus: filemtime($this->program)
focus: preg_replace
```

`stamp.json` lists every file that the pages were made of. The folders are in it too: a new file changes no other file, but it changes the time of
its folder. And if the engine is newer than the pages, all is made again, so an update of the package shows at once.

The `preg_replace` is a scar. Node measures time in thousandths of a second, PHP in whole seconds. Without cutting off three digits, every
page would always be old.

The pages are in `storage/framework/cache/codebook`: Git ignores that folder in every Laravel project, and `cache:clear` leaves it alone. An
application with the books of several projects sets `codebook.output` to another folder for each, and `codebook.home` to the address of its link
"All books". [Codebook library](https://github.com/atendwa/codebook-library) does that.

## Starting Node

- **One at a time.** Two open tabs would write the same pages. [Engine.build](src/Engine.php#Engine.build) takes a file lock and, once it has
  it, asks again whether the pages are old. Usually the first tab has done the work by then.
- **Finding it.** A web server does not have the `PATH` of your terminal, so [Node.path](src/Support/Node.php#Node.path) also looks where nvm and
  Homebrew put it.
- **A broken book is no failure.** The program ends with an error for a book that is not true, but it made a page that says why. So
  `Engine.make` fails only when there is no such page.
- **Living without it.** In a container without Node, the last pages are shown, with a line that says they are old.

> [!security]
> A page name comes from the address, so it could be `../../.env`. `ShowBook.find` resolves the path, and sends only files inside the
> folder of the book, and only of known types.

```quiz
ask: Why is a folder in `stamp.json` as well as the files in it?
right: A new file changes the time of its folder, but of no other file
wrong: Folders are faster to compare than files
wrong: PHP cannot read the time of some files
why: Without the folders, a new class would not show until some known file changes.
```
