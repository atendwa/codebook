# The format

```text
.codebook/
  book.json        what is in the book, and in which order
  chapters/*.md    one file for each chapter
  images/*         pictures and diagrams, if any
  notes/*.md       written by the skill codebook-notes, not shown in the book
  lock.json        the code each chapter was written about. Made by the build: commit it, never edit it
```

## book.json

| Field | Meaning |
|---|---|
| `mode` | `documentation` or `learn`. In documentation, `check` also says what no chapter mentions, and which chapter is too long |
| `type` | What the project is: `project` (an application or a program), `package` (others install it into their own project) or `mobile` (an app for a phone). Always write it: the library of books makes its tabs and tags from it |
| `public` | `true` when anyone can install it, such as from Packagist. Leave it out for everything else |
| `title` | The name of the project and nothing else: "Whitelist", not "Whitelist documentation" or "How Whitelist works". The cover already says the mode |
| `summary` | One or two sentences on what it is about. Shown with the title on the shelf and the first page |
| `source` | Folders to read, such as `["app", "modules", "routes"]`. Files that git ignores are never read. Without it: everything |
| `exclude` | Patterns to leave out: `["**/testdata/**"]` |
| `reader_knows` | Names that may be used as asides: `["php", "laravel"]` |
| `parts` | `[{ "title": "Start here", "chapters": ["what-it-does"] }]`. The names are files in `chapters/` |
| `color` | The ink of the book: `iris`, `blue`, `teal`, `rose` or `amber`. Without it: `blue` for documentation, `iris` for learn. One colour for each project: its books share it |
| `slug` | The name in the address. Without it, the name of the project's folder |
| `root` | Only when the book is not inside its project, or covers several: the path to the folder that holds them all |

## A chapter

````markdown
---
title: Nothing is lost when the hub is down
summary: Every report goes to disk before it is sent.
kind: feature                       # introduction | concept | feature | reference | decision
needs: [errors-are-values]          # chapters or ideas to know first
teaches: [rename-is-atomic]         # ideas explained here
finds: select_statement             # for a concept: list every place in the project that does this
---

Text before the code introduces it.

```codebook
show: internal/queue/queue.go#Queue.Add
focus: os.Rename
```

Text after the code explains it.

## A heading starts the next piece
````

`title` and `summary` are required. Quote a value that holds `: ` or starts with `(`, `[`, `*` or `"`.

### The codebook block

One `name: value` on each line. Do not quote the values.

| Line | Meaning |
|---|---|
| `show: file#Name` | A function, type, class or constant |
| `show: file#Type.Method` | A method, also in PHP: `SaveSessions.php#SaveSessions.fromEvents` |
| `show: file` | A whole file. For short ones, and for settings in any language. In a long stylesheet, give each place you talk about a `focus`: the box opens at the first |
| `focus: text` | Marks each line with this text and dims the rest. Repeat it for more |
| `step: file#Name \| what happens` | Repeat it to show a path through the code, step by step |
| `map: folder` | Draws which folders use which. Nothing after the colon means the whole project |

A chapter may have many blocks. Put a `##` heading between them, because text after a block belongs to that block.
Names work in PHP, Go, JavaScript, TypeScript, Python, Dart and Kotlin. A class inside a class is `Outer.Inner`, a Dart constructor `Type.new` or `Type.name`, and what is in a Kotlin companion counts as in its class. JavaScript also has `object.method` for an object at the top of a file. Other files can only be shown whole.
Beside code there is half the width: keep tables there to two or three short columns.

### Lists

A `list` block shows **everything** of one kind. The program finds it, with its settings and its own description. You add notes to the
ones that matter: those come first and in your order, the rest is folded away below.

````markdown
```list
of: jobs
only: modules/Orders
SendOrderToKitchen: Needs a queue worker. Without one, orders are paid and nobody cooks.
```
````

`of` is one of `commands`, `schedule`, `jobs`, `observers`, `listeners`, `events`, `notifications`, `mail`, `middleware`, `policies`,
`providers`, `models`, `resources` (Filament), `android` (services, receivers and screens in its manifest, or in the `nativephp.json` of a plugin), `permissions` or `packages`. `only` is optional: one folder. Any other line is a name, as `facts`
writes it, and your note. New jobs appear by themselves. A note about one that is gone is an error.

### Questions

A `quiz` block is one multiple choice question. It is shown at the end of its chapter, and in the test over the whole book.

````markdown
```quiz
ask: Which method saves a report to disk before it is sent?
right: internal/queue/queue.go#Queue.Add
wrong: internal/hub/hub.go#Hub.Send
wrong: internal/queue/queue.go#Queue.Read
why: Everything goes through the queue first, also when the hub is up.
```
````

| Line | Meaning |
|---|---|
| `ask`, `why` | The question, and the reason that is shown after the answer. Both are required |
| `right`, `wrong` | One right answer and at least two wrong ones. The build mixes them |
| `show`, `focus` | Optional: code to show with the question, for "what does this do?" |

An answer written as `file#Name` is shown as that name. The build stops when it does not exist any more.

### Asides

```markdown
> [!laravel]
> The same idea as `Storage::move()`.
```

`try` (an exercise, with a box to tick), `why`, `careful`, `security`, and any name in `reader_knows`.

### Links and pictures

- Another chapter: `[the queue](the-queue.md)`
- Code: `[Queue.Add](internal/queue/queue.go#Queue.Add)`. A name in backticks, such as `` `Queue.Add` ``, becomes a link by itself when
  the build is sure which one is meant.
- A picture: `![What it shows](../images/flow.png)`
- An ordinary code block is shown as an illustration that is not from the project. Use it for commands and comparisons only.
- HTML is shown as text.

### `finds`

The name of a node in the [tree-sitter](https://tree-sitter.github.io) grammar, such as `go_statement`, or a query in brackets.

## What `check` says

| Word | Meaning |
|---|---|
| `wrong` | A name, file, chapter, picture or link does not exist, or a secret would be shown. The book is not built |
| `reread` | The code of a chapter changed, or marked text is gone. Comments, layout and moving code do not count |
| `look at` | Something is not mentioned, not used, taught twice, too long, or in the wrong order |
| `note` | A note waits to become a chapter |

It ends with an error for the first two, so it can run in CI.
