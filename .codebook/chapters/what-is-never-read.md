---
title: What is never read
summary: Three fences between your secrets and a page.
kind: decision
---

The pages hold source code, and a book is often shared. So the question is not only what to show, but what must never get near a page.

## Fence one: files that are not opened

```codebook
show: engine/project.js#neverRead
```

Settings files, keys, `vendor`, `node_modules`, `storage`, and other books. The list is fixed: no `book.json` can switch it off.

## Fence two: what Git ignores

What you keep out of Git, you do not want in a book.

```codebook
show: engine/project.js#filesIn
focus: core.fsmonitor=false
focus: filesBelow(folder, '', ignoredAbove(folder))
```

Git itself gives the best answer, so it is asked first. The odd setting `core.fsmonitor=false` is there because the settings of a project may name
a program for Git to start. Reading a stranger's code must not run it.

Containers often have no Git. Then the engine reads `.gitignore` files itself, in [ignoreRules](engine/project.js#ignoreRules). This was
missing at first: without Git, ignored files ended up in the book. A test now compares both ways on the same folder.

> [!careful]
> Only `.gitignore` files are read then. What you ignore in your own global Git settings is not known without Git.

## Fence three: text that looks like a secret

A key may sit in an ordinary file. [looksSecret](engine/project.js#looksSecret) holds patterns for private keys, for tokens of well known
services, and for long passwords in quotes. Such a file gets no page, a chapter that shows it is an error, and `check` warns about it.

This is a net, not a promise. A short password in plain words goes through it.

```quiz
ask: `config/services.php` holds a real token in quotes. Git tracks the file. What happens?
right: The file gets no page, and `check` warns that it looks like a secret
wrong: It is shown, because Git tracks it
wrong: It is never opened, because it is a settings file
why: The first two fences let it through. The third looks at the text.
```
