---
title: Pages without a framework
summary: Plain files, one script, and all colours from one number.
kind: decision
---

Each page is a complete HTML file. There is no Vue, no Livewire and no build step for the front. You can open the folder without any server, and
a book from today will open in ten years.

## Made with plain functions

[page](engine/render.js#page) and its helpers are functions that return text. The price is that nothing is escaped by itself, as Blade does it.
Therefore the rule at the top of the file: whatever comes from a project or a chapter goes through [esc](engine/highlight.js#esc). The Markdown
library runs with `html: false`, so markup in a chapter is shown and never runs.

## What the script adds

Reading works without `app.js`, and without `grid.js`, which only rounds the boxes on a front page up to whole squares. `app.js` adds what needs memory or movement: search, the card about a name, questions, how far you are.

The card needs to know every symbol of the project. That is in one file, `data.js`, made by [dataOf](engine/render.js#dataOf) and shared by all
pages. "Used by" is not even in it: the file says what each symbol **uses**, and the browser turns that around when the first card opens.

What you have read is kept in the browser's `localStorage`, together with a hash of the chapter. When the chapter is changed later, the hash
differs, and the front page says "Updated".

"Mark as read" sets this for all chapters at once. A shelf knows only the names of the chapters, so it writes `true` in place of the hash, and the book fills in the
hash at the next visit. A change between those two moments is not noticed. What was read before the click stays in `before`, for whoever clicked by mistake.

## Colour from one number

```codebook
show: assets/style.css
focus: --h: 256
focus: --accent: oklch(.5
focus: --code: oklch(.98
```

Colours are written in `oklch`: lightness, strength, and a hue between 0 and 360. All of them use the same hue, `--h`. A cover with another
colour changes that number, and everything on it follows. Lightness means the same for each hue, so text stays readable in all of them.
With hex codes, each colour would need its own twenty values.

The highlighter is the exception: always yellow, because it means something.

> [!try]
> Set `"color": "rose"` in a `book.json` and reload. Then change the `5` behind `[data-color=rose]` in `style.css` to `140`, run
> `npm run build`, and open the list with `codebook serve`: a green cover, with no other change.

```quiz
ask: A chapter holds the text `<script>alert(1)</script>`. What does the reader see?
right: Exactly that text
wrong: A message, because Markdown allows HTML
wrong: Nothing, because it is removed
why: HTML in Markdown is switched off, and what comes from a chapter is escaped.
```
