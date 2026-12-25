---
title: Finding jobs, observers and commands
summary: How "At a glance" knows Laravel without running it.
kind: feature
needs: [syntax-tree]
---

What runs by itself is the hardest thing to discover in somebody else's project. So the engine makes lists of it, and in documentation
`check` complains when a chapter forgets one.

## What is this class?

```codebook
show: engine/inventory.js#kindOf
focus: ancestors(symbol, project)
focus: 'Illuminate\\Contracts\\Queue\\ShouldQueue'
focus: /.Observer$/
```

It asks three kinds of questions, the reliable ones first:

1. **What does it extend or implement?** [ancestors](engine/inventory.js#ancestors) climbs through your own base classes as well.
2. **What is it called?** An observer extends nothing, so only its name tells.
3. **Where is it?** A class in `Listeners` with a method `handle` is a listener.

The order matters. A mail that is also queued implements `ShouldQueue`, but the question about `Mailable` comes earlier, so it is a mail.

## What is written as a chain of calls

`Schedule::command('orders:close')->dailyAt('23:00')` is no class at all. [readCalls](engine/inventory.js#readCalls) starts at the end
of the chain and goes back to its beginning, collecting each call. The beginning says what runs, the rest says when.

## What it cannot see

The list holds what is **written in your code**. A task that a package adds is not there. In Laravel, `php artisan schedule:list` shows those,
because it starts the application. The skill tells agents to run it, after a real project turned out to have nine such tasks.

```quiz
ask: Your class extends your own `BaseJob`, which implements `ShouldQueue`. Is it listed as a job when it is not in a folder `Jobs`?
right: Yes, because the parents of the parents count too
wrong: No, it must implement `ShouldQueue` itself
wrong: Only when its name ends in `Job`
why: `ancestors` climbs from class to class through the project, up to the names from the framework.
```
