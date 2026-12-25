---
title: Code as a tree
summary: Why a parser, what it gives, and how a name in a chapter finds its function.
kind: concept
teaches: [syntax-tree, symbol]
finds: "(call_expression function: (identifier) @name (#eq? @name \"walk\"))"
---

To show `SendOrder.handle`, the engine must know where the method starts and ends. Searching for `function handle` fails quickly: the
words may be in a comment, two classes may have one, and the closing bracket is anybody's guess.

A **parser** knows the grammar of a language and turns the text into a tree:

```text
class_declaration
├─ name: SendOrder
└─ body
   └─ method_declaration
      ├─ name: handle        ← each node knows where it starts and ends
      ├─ parameters
      └─ body
```

Codebook uses [tree-sitter](https://tree-sitter.github.io), the parser inside several code editors. It reads many languages in one way, and
copes with code that is half finished: a mistake becomes one odd node, not a refusal.

> [!php]
> `PhpToken::tokenize()` gives a flat list of words. A tree also says what is inside what, and that is the question here.

## From nodes to symbols

Every language file answers the same question: which nodes have a name that a chapter may use? Each becomes a **symbol**.

```codebook
show: engine/languages.js#php.symbols
focus: const key = file.namespace
focus: memberName.text}`, key:
```

A symbol has two names. The `id` is for people: `SendOrder.handle`. The `key` is for the engine, unique in the whole project:
`App\Jobs\SendOrder.handle`. Two classes may share an id. They never share a key.

## Finding one

```codebook
show: engine/book.js#find
focus: file.symbols.find
focus: elsewhere
```

The happy path is one line. The rest is for the day it fails: a moved file or a renamed method gets a hint about where it is now.
An error that says only "not found" would send you searching for something the engine already knows.

> [!try]
> Save this as `tree.mjs` in the Codebook folder and run `node tree.mjs`:
>
> ```js
> import { createRequire } from 'node:module'
> const { Parser, Language } = createRequire(import.meta.url)('./build/parser/tree-sitter.cjs')
> await Parser.init()
> const parser = new Parser()
> parser.setLanguage(await Language.load('build/parser/tree-sitter-php.wasm'))
> console.log(parser.parse('<?php class A { function b( { } }').rootNode.toString())
> ```
>
> The bracket is missing on purpose. The class and the method are still in the tree, with `ERROR` or `MISSING` at the place that is wrong.

```quiz
ask: Two classes called `Order` live in different namespaces. How does the engine keep them apart?
right: By their key, which holds the namespace
wrong: By their id, which gets a number
wrong: By the order in which their files are read
why: The id is only the readable name. In a chapter the file before the `#` says which one is meant.
```
