---
title: Teach it a language
summary: What JavaScript needed, as a guide for the next one.
kind: feature
needs: [syntax-tree, certain-and-possible]
---

JavaScript was added for this book: Codebook could not show its own functions. It took one object and four small changes, which makes it a good
example.

## The object

A language answers up to five questions: which grammar, which files are tests, which **symbols** a file has, which **uses** are in it, and what its **imports** mean.

```codebook
show: engine/languages.js#javascript.symbols
focus: jsStatements(
focus: add(name.text, node, name)
focus: value?.type === 'object'
```

Most of the work is deciding what deserves a name. Only what stands at the top of a file: a variable inside a function is no place that a
chapter points at. Methods of an object at the top count too, because that is how this file itself is written.

[jsStatements](engine/languages.js#jsStatements) takes care of two habits of the language: `export` wraps a declaration in another node, and an old
script is often one big function that is called at once. The script of these pages is.

## The other changes

1. The grammar is copied in `bundle.mjs`. `@vscode/tree-sitter-wasm` has many ready, and `@repomix/tree-sitter-wasms` has more.
2. The extensions are in the list [languages](engine/languages.js#languages).
3. Files with very long lines are not parsed: in [readProject](engine/project.js#readProject), `isReadable` keeps out code that was made small by a program.
4. The format in the skill says that names work in it.

## Try the grammar on real code first

A grammar is made by volunteers and can be behind the language. Of the Dart ones, one stopped at `?item` in a list and lost whole classes.
So count the `ERROR` nodes over a few real projects before you write anything, and compare. For the last few there is a way out:

```codebook
show: engine/mobile.js#kotlin.forParser
```

The parser gets a text of the **same length** with the difficult spot replaced. `readProject` then makes the tree read its words from the real
text, so no name, place or fingerprint is touched.

## What came for free

What `link`, `fingerprint`, the map and the cards do with it needed no change. They know symbols and uses, not languages.

> [!try]
> Print a tree first, as in [code as a tree](code-as-a-tree.md), with the grammar of the language you want. The names of its nodes are what you
> write into `symbols`. Guessing them costs more time than looking.

```quiz
ask: You add Python and forget `uses`. What happens?
right: The build stops with an error, because every language must have it
wrong: Python code is shown, only without links
wrong: Python files are shown whole, as before
why: `link` calls `uses` on each parsed file. Only `prepare`, `imports` and `forParser` may be missing, which the `?.` in `readProject` allows.
```
