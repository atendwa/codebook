---
name: codebook-notes
description: While building or changing a feature, write down what only the builder knows (why, what was given up, what went wrong) as a short note that Codebook can later turn into a chapter. Use at the end of a feature, fix or design decision in any project that has a .codebook folder, or when asked to document work for Codebook, for the book, or for a workbook.
---

# Notes for Codebook

Codebook turns a project into a book that teaches its code. The code itself can be read later by anyone. The **reasons** cannot, so
write those down now, while you still know them. A note takes two minutes. Another skill, `writing-codebook`, makes the chapter.

## When

- After a feature, a fix that taught something, or a choice between two ways. One note for each.
- **Always** after adding or changing something that runs without anybody clicking on it: a command, a scheduled task, a job, an observer or
  a listener. Also after adding a package or a connection to another system. The next developer cannot stumble upon these.
- When you stop with work half done: what is left, and what you would do next.
- Not for renames, formatting, version updates or anything the commit message already says in full.

## How

1. Look in `.codebook/notes/` for a note about the same thing. Update it if there is one.
2. Otherwise write `.codebook/notes/short-name.md` in the form below. Create the folder if needed.
3. If there is a `.codebook/book.json`, run `php artisan codebook check` (Laravel) or `codebook check`, if either exists. Correct any name it cannot find.
   If it lists chapters to reread **because of your change**, tell the user, or use `writing-codebook` to bring them up to date.

````markdown
---
title: Reports survive when the hub is down
kind: feature                  # feature | decision | concept
code:                          # where it is, in the order it runs. File#Name, file#Type.Method, or a whole file
  - internal/queue/queue.go#Queue.Add
  - internal/agent/agent.go#Agent.flush
ideas: [rename-is-atomic]      # what somebody new to the language or the project could learn here
---

## What it is for
The need, in one or two sentences, before any detail of how.

## How it goes
The path from start to end. One line for each step, naming the code.

## Why it is like this
Each choice, what else was considered, and what was given up.

## What can hurt
What happens when it fails, runs twice or does not run. What must not be touched without knowing something first.

## What went wrong
Mistakes, surprises, and what a test did or did not catch. Often the most useful part.

## Questions
What should the next developer be able to answer before changing this? With the answer.

## Try it
A small change that shows how it works, and what happens. Only if you really did it.
````

## Rules

- **Never write a line number or copy code from the project.** Name the symbol. Codebook finds the code and notices when it changes.
- **Never invent a reason.** Say who decided and why, or write "Not known".
- Leave out a heading that has nothing under it.
- Never write secrets, `.env` values, real addresses, names of customers or other personal data.
- Plain English and short sentences.
