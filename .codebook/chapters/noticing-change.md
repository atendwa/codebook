---
title: Noticing that code changed
summary: A fingerprint that ignores layout, and a lock that only a person can turn.
kind: feature
needs: [syntax-tree]
teaches: [fingerprint]
---

A name that is gone is easy to notice. The dangerous case is a method that is still there and does something else. The chapter reads well
and is wrong.

## A fingerprint of the meaning

A hash of the text would cry wolf: each run of Pint would mark half the book. So the hash is made from the tree.

```codebook
show: engine/project.js#fingerprint
focus: isComment(node)
focus: node.childCount === 0
focus: part !== ','
```

It walks to the leaves of the tree, which are the words of the code, and leaves out comments. Spaces and line breaks are not in the tree at all.
A comma before a closing bracket is dropped too, since formatters add one when they break a line. What remains changes only when the code
does.

Python is the exception: there, spaces say where a block ends. So the end of each block counts as a word.

In a file without a parser, such as a settings file, there is no tree. Then lines are compared, without empty ones.

## The lock

```codebook
show: engine/book.js#saveLock
focus: known && !confirmed.includes
```

`lock.json` keeps, for each chapter, the fingerprint and the code it was written about. The line that matters: **what is known already is never
replaced**, except for a chapter that somebody confirmed. Building the book again a hundred times does not make a stale chapter fresh.

> [!laravel]
> The opposite of `composer.lock`, which every update may write. This lock says "a person has read this", and a program cannot say that.

The old code is kept as well, not only its hash. So the page can show what changed, and whoever corrects the chapter need not search the
history. Commit the file: without it, the next person starts with "all is well".

```quiz
ask: You rename a variable inside a method that a chapter shows. What does `check` say?
right: "reread", because the words of the code changed
wrong: Nothing, because the method does the same as before
wrong: "wrong", because the chapter names something that is gone
why: The engine cannot know that two versions do the same. A new name may well be in the text of the chapter.
```

```quiz
ask: A colleague changes shown code and builds the book twice. Is the chapter still marked?
right: Yes, until somebody confirms it
wrong: No, the second build has the new code in its lock
wrong: Only on the colleague's computer
why: `saveLock` keeps what is known. Only `confirm` replaces it.
```
