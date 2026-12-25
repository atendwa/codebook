---
title: What Codebook is
summary: Chapters name code, a program puts the real code in and checks the names.
kind: introduction
---

Documentation goes wrong quietly. Somebody renames a class, and the page about it still reads well. Codebook turns that into an error
you can see.

It rests on one rule: **programs supply facts, people and agents supply explanations.** A chapter never contains project code. It says
`show: app/Jobs/SendOrder.php#SendOrder.handle`, and the build finds that method and prints it as it is today.

So the project has two halves that meet in a folder of plain files:

| Half | Does | Where |
|---|---|---|
| The skills | Tell an agent how to write a chapter that is short and true | `skills/` |
| The engine | Reads code, checks chapters, makes pages. Uses no AI | `engine/`, `assets/` |
| The meeting place | `book.json`, `chapters/*.md`, `lock.json` | `.codebook/` in each project |

The Laravel package in `src/` is a thin layer over the engine: a route, a command, and the decision when to build.

> [!laravel]
> Compare it with Blade. A chapter is the template, your source code is the data, and the pages are a compiled cache that is made again
> when either changes. Unlike Blade, it refuses to compile when the data it asks for does not exist.

## What it does not do

It does not run your project, and does not need it to work. It only reads text. That makes it safe for any project and quick, and it is the
reason for its one weakness: what exists only while the program runs, it cannot see. A route that a package adds, or a class name that is
put together from pieces, is not in the book.

```quiz
ask: A class that a chapter shows is renamed. What does the reader see?
right: An error that names the chapter and the missing class
wrong: The old code, with a note that it is old
wrong: The chapter without that piece of code
why: A name that does not exist is an error, and a book with an error is not built. The page says what to correct.
```
