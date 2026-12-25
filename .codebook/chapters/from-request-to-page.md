---
title: From a request to a page
summary: What happens between opening /dev/codebook and seeing a chapter.
kind: feature
---

Most visits do almost nothing: compare some times, send a file. The long way is only taken when something changed.

## In PHP: is there anything to do?

```codebook
step: src/Http/ShowBook.php#ShowBook.__invoke | The route calls this for every page, picture and style
step: src/Http/ShowBook.php#ShowBook.refresh | For a page only: find the book, and ask whether it is old
step: src/Engine.php#Engine.isStale | Compares the time and size of every file that the pages were made of
step: src/Engine.php#Engine.build | Takes a lock and starts Node
```

## In Node: make the book

```codebook
step: engine/build.js#buildAlone | The start of the engine, for one book
step: engine/book.js#readBook | Reads book.json, then does all that follows
step: engine/project.js#readProject | Every source file becomes a tree, with its symbols and what uses what
step: engine/inventory.js#inventoryOf | Finds commands, jobs, observers and so on
step: engine/book.js#fillChapter | Puts code into each chapter, and reports what is wrong
step: engine/render.js#renderBook | Makes all pages in memory
step: engine/render.js#writeSite | Writes only the pages that differ
```

Then PHP goes on as if nothing had happened, and sends the file.

## The answer is always a page

```codebook
show: engine/build.js#buildAlone
focus: isBroken(book)
focus: 'stamp.json'
```

When a chapter is wrong, the good pages from last time stay, and a file `broken.html` appears beside them. `ShowBook.__invoke` shows that
file first. The next good build removes it, because `writeSite` deletes everything that is not part of the new book.

The stamp is made **before** the pages. If you save a file while the build runs, the stamp holds the old time, and the next visit
builds again. The other order would lose that change.

```quiz
ask: Nothing changed since the last visit. Does opening a chapter start Node?
right: No, PHP compares file times and sends the page
wrong: Yes, but Node stops at once when it finds nothing new
wrong: Only for the first chapter of each visit
why: `Engine.isStale` reads `stamp.json` in PHP. Node starts only when a time or a size differs.
```
