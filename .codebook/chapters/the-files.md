---
title: Which file does what
summary: Ten files in the engine, and the order in which they need each other.
kind: reference
---

The engine is flat: ten files in one folder, and each may only use the ones that are more basic.

| File | Knows about |
|---|---|
| `languages.js` | What a function, a class and a use look like in PHP, Go, JavaScript and TypeScript |
| `mobile.js` | The same for Dart and Kotlin |
| `python.js` | The same for Python |
| `project.js` | Which files to read, and how to join them into one project |
| `inventory.js` | What a job, an observer or a scheduled task looks like in Laravel |
| `book.js` | Chapters: their blocks, links and questions, and everything that can be wrong with them |
| `highlight.js` | Colours, and links on names inside code |
| `map.js` | Drawing which folder uses which |
| `render.js` | Turning a checked book into HTML |
| `build.js` | One book, or a shelf of books, on disk |
| `serve.js` | The small server behind `codebook serve` |
| `cli.js` | The commands |

`assets/style.css`, `assets/app.js` and `assets/grid.js` are what the browser gets.

## Where a change belongs

- Codebook does not find a function in your code: `languages.js`.
- It finds the class, but does not see that it is a job: `inventory.js`.
- A new line in a chapter's block, or a new check: `book.js`.
- It is right but looks wrong: `style.css`, then `render.js`.
- It builds too often or not often enough: [stampOf](engine/build.js#stampOf) and [Engine.isStale](src/Engine.php#Engine.isStale). They are two
  halves of one agreement: Node writes the times and PHP compares them.

There is one function that everything goes through:

```codebook
show: engine/book.js#readBook
focus: readProject
focus: fillChapter
focus: report('error', 'book.json'
```

Nothing in it stops at the first mistake. Each step **reports** a problem and goes on, so one `check` shows all of them. Only a `book.json`
that cannot be used ends it early, since nothing after that would make sense.

```quiz
ask: A scheduled task is written in a new way that Laravel allows, and "At a glance" does not show it. Where do you look?
right: engine/inventory.js#readCalls
wrong: engine/languages.js#walk
wrong: engine/render.js#factsHtml
why: The page only shows what the inventory found, and the languages know nothing about Laravel.
```
