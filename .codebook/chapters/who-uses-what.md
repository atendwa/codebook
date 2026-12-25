---
title: Who uses what
summary: Joining files into one project, and being honest about guesses.
kind: concept
needs: [symbol]
teaches: [certain-and-possible]
---

Choose a name in any piece of code and a card says "Used by". That answer needs all files at once, so it is made in two rounds.

## First collect, then connect

```codebook
show: engine/project.js#readProject
focus: file.language.symbols(file)
focus: project.byKey.set
focus: for (const file of parsed) link
```

The first round reads every file and fills `byKey`, a register of everything with a name. Only then does [link](engine/project.js#link)
go over the files again, and look up each use in that register. In one round, a file could not point to one that is read later.

## Certain, or possibly

In `$this->mailer->send($order)` the method is clear only if the type of `mailer` is. PHP code often states it, in a property or a parameter.
Then the use has a `key`, and the link is certain. Otherwise there is only a method name:

```codebook
show: engine/project.js#link
focus: if (certain) add
focus: possible.length <= 3
```

With one to three methods of that name in the project, the card of each says "possibly". With more, nothing is said: a list of twelve
candidates is noise.

**A missing link is better than a wrong one.** The languages follow the same rule. In [goLocals](engine/languages.js#goLocals) and
[jsLocals](engine/languages.js#jsLocals) a name that is declared anywhere in a function counts as local in all of it. This is not how
the languages work exactly. It can lose a link, but never point to the wrong place.

> [!laravel]
> An editor with Laravel support also knows facades, container bindings and `__call`. Codebook does not. `Mail::send()` is a use of
> something outside the project, and gets no link.

```quiz
ask: A call `$service->run()` has no type, and five classes have a method `run`. What does the card of each `run` say?
right: Nothing about this call, because five is too many to guess
wrong: "Possibly", with a link to this call
wrong: That it is certainly used here
why: Up to three candidates are named as possible. Beyond that, naming them says nothing.
```
