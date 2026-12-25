---
title: A chapter in pieces
summary: From Markdown to scenes, and how code gets into them.
kind: feature
needs: [symbol]
---

On a wide screen the code stands beside the text that explains it. Markdown has no such thing. The engine finds it in the order of what
you write.

## Tokens, not text

A Markdown library turns the chapter into a list of tokens: a heading, a paragraph, a fenced block. Codebook adds no syntax of its own. Its
blocks are ordinary fences named `codebook`, `list` and `quiz`, so a chapter is still readable on GitHub.

```codebook
show: engine/book.js#scenesOf
focus: token.tag === 'h2'
focus: scene.after : scene.before
```

A **scene** is some text and at most one piece of code. A `##` heading starts a new one, and so does a second block. What comes before the
block and what comes after it are kept apart, because on a narrow screen the code goes in between.

## Putting the code in

```codebook
show: engine/book.js#show
focus: find(book.project, block.show)
focus: looksSecret(code)
focus: line.includes(text)
focus: known.hash !== hash
```

Here most promises of the project are kept, in one function:

1. The name must exist.
2. Nothing secret is shown.
3. Every `focus` must still be on some line. If not, the chapter talks about something that is gone.
4. The code is compared with what it was when the chapter was written. That is the [next chapter](noticing-change.md).

## Why not YAML in the blocks

[parseBlock](engine/book.js#parseBlock) reads `name: value`, one on each line, and takes the rest of the line as it is. In YAML, a focus such as
`if (a: b)` would need quotes, and whoever forgets them gets a confusing error. The top of a chapter is YAML, because titles and lists
are what YAML is good at.

```quiz
ask: You write text, a code block, more text, and a second code block without a heading between. Where does "more text" belong?
right: To the first block
wrong: To the second block
wrong: To both, so it is shown twice
why: A block takes the text that follows it. A `##` heading before the second one gives it text of its own.
```
