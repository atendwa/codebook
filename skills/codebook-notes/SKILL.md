---
name: codebook-notes
description: Saves the reasons behind a change (why, what was given up, what went wrong) as a short note for the project's Codebook. Use after finishing a feature, a fix that taught something or a design decision in a project with a .codebook folder, or when asked to note something for the book.
---

# Notes for Codebook

Code can be read later by anyone. Its **reasons** cannot, so save them while you know them. `writing-codebook` turns notes into chapters.

**Write one** after a feature, an instructive fix or a choice between two ways, and always after adding something that runs without a click
(command, scheduled task, job, observer, listener), a package, or a link to another system. Also when work stops half done.
**Skip it** for renames, formatting, updates, and anything the commit message already says in full.

1. Search `.codebook/notes/` for the same subject and update that note. Otherwise create `.codebook/notes/short-name.md`.
2. Use the headings below that have something to say. Most notes need 10 to 25 lines.
3. If `.codebook/book.json` has no `type`, add it: `project`, `package` or `mobile` (and `"public": true` if anyone can install it).
4. Run `php artisan codebook check`, or `codebook check` outside Laravel, if either exists. Correct names it cannot find. If your change
   made chapters `reread`, update them with `writing-codebook`, or tell the user.

````markdown
---
title: Reports survive when the hub is down
kind: feature                  # feature | decision | concept
code:                          # in the order it runs: file#Name, file#Type.method, or a whole file
  - internal/queue/queue.go#Queue.Add
---

## What it is for
## Why it is like this
Each choice, what else was considered, what was given up.
## What can hurt
When it fails, runs twice or does not run. What must not be touched without knowing something first.
## What went wrong
Surprises, and what a test did not catch. Often the most useful part.
## Left to do
````

- Name symbols. No line numbers and no copied code: both go stale.
- Never invent a reason. Write "not known".
- No secrets, `.env` values, real addresses, or names of people and customers.
- Plain English, short sentences.
