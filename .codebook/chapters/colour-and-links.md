---
title: Colours and links in code
summary: Two programs that disagree about where words end, joined by position.
kind: feature
needs: [certain-and-possible]
---

Colours come from Shiki, which uses the grammars of VS Code. Links come from tree-sitter. Each cuts a line into pieces in its own way, and neither
knows the other.

## Joined by position

```codebook
show: engine/highlight.js#lineHtml
focus: usesBetween(file, position, end)
focus: Math.min(use.end, end)
```

Both say where in the file a piece begins and ends. So for each coloured piece the engine asks which links lie in that stretch, and cuts
the piece there. A link that runs over two colours becomes two links, side by side.

[usesBetween](engine/highlight.js#usesBetween) runs for every piece of every line, and a file may have thousands of links. So it does not look
through all of them: they are sorted, and it halves the list until it finds the first.

## The slowest step is kept

```codebook
show: engine/highlight.js#pieces
focus: digest(
focus: renameSync
```

Colouring takes longer than everything else together. But the same text always gets the same colours, so the answer is stored under a hash
of the text. There is nothing to clear when a file changes: other text has another hash.

The answer is written to a temporary name first and then renamed. A second build at the same moment sees the whole file or none, never half
of one.

> [!laravel]
> Like `Cache::rememberForever` with a hash of the input as its key. Such a cache cannot be out of date, only too large.

What is stored is lengths and names (`keyword`, `string`), not colours. The colours are in the CSS, so light and dark need no second build.

```quiz
ask: You change the colour of strings in `style.css`. Must the cache be emptied?
right: No, it holds the names of the kinds, not their colours
wrong: Yes, all code was coloured with the old one
wrong: Only for files that were shown before
why: `pieces` keeps lengths and names. The style decides how a name looks.
```
