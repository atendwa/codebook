---
name: writing-codebook
description: Writes and updates a Codebook, a project's book in .codebook that is checked against its code. Use to document a project, for onboarding or a handover, to teach a language or concept from the code, to add chapters or quiz questions, to turn notes into chapters, when `codebook check` reports chapters to reread, or to find which of several projects have no book yet.
---

# Writing a Codebook

`.codebook/` holds `book.json` and a Markdown file for each chapter. A program puts the real code in, checks every name, and makes a
website. **It supplies the facts, you supply what code cannot say:** what a thing is for, why, what hurts, where to start. So never type
project code, signatures, line numbers, lists of classes or "called by" into a chapter. Name the symbol.

## Read only what you need

| Task | Read |
|---|---|
| New book, or a chapter of another kind | [format.md](format.md), then the file of the mode |
| Mode `documentation`: find your way in a project | [documentation.md](documentation.md) |
| Mode `learn`: understand a language or a design in depth | [learn.md](learn.md) |
| Update a chapter, turn a note into one | This page, and the chapter |
| A project with more than 500 source files, when `graphify` is installed | [graph.md](graph.md): ask who uses what instead of searching |
| Several projects: which have no book, or which share code | [many-projects.md](many-projects.md) |

Take `documentation` unless somebody says what they want to learn.

Commands are `php artisan codebook …` in Laravel with the package, `codebook …` elsewhere:
`facts` (everything that exists, with places; `facts jobs` in Laravel or `codebook facts . jobs` for one kind), `check` (what is not true or not mentioned), `gaps` (much used code that no chapter
shows), `confirm <chapter>`, `build`.

## A new book

1. **Look, cheaply.** `facts | grep '^[a-z]'` counts each kind. When it is a lot, read one kind at a time. Then README, `git log --oneline -20`, `.codebook/notes`. Then the entry points, and the one path that matters most,
   from start to end. Search for names instead of reading folders. Do not read what `facts` already told you. Things that do not depend on each other go
   in one command: reading several files, or tests beside static analysis.
2. **Plan.** Parts and chapters, one line each. Show the plan if the owner is there to answer, with one message of questions that only
   they can answer: what breaks, what is half done, what they would do differently.
   Then look for what nobody mentions, because this is what a reader pays for:
   - **As a stranger:** which routes, commands or files answer without asking who it is?
   - **When it fails:** what does the caller get when each other system is away, slow, or says "not found"? Try it on a copy with a fake answer.
     The code rarely shows it, and it is often not what the owner thinks.
   - **From a clean computer:** which settings have no default and are missing in the example? In Laravel:
     `comm -23 <(grep -rhoP "env\('\K\w+(?='\))" app config modules 2>/dev/null | sort -u) <(grep -oP '^#? ?\K\w+(?==)' .env.example | sort -u)`.
     Laravel's own optional ones are in it too: look for the project's.
   - **Installed, not used:** packages, containers and models that came with a template.
3. **Write** `book.json` and all chapters, then `check` once. It names every mistake together. `book.json` always has a `type`:

   | `type` | When |
   |---|---|
   | `mobile` | It runs on a phone: Flutter, `nativephp/mobile`, an Android or iOS app |
   | `package` | Others install it into their project: `"type": "library"` in `composer.json`, a Laravel provider under `extra`, a library for npm or Go |
   | `project` | Everything else: a website, a server, a desktop app, a program |

   Add `"public": true` only when anyone can install it. For Composer: `https://repo.packagist.org/p2/<vendor>/<name>.json` answers 200.
4. **Verify** (below), look at the pages, report.

## Verify: this decides whether the book is worth having

A chapter that is wrong costs more than one that is missing. `check` proves that names exist, not that sentences are true. So go through
every claim about behaviour: times, limits, what happens on failure, who may do what, which programs it needs. This lists most of them:

```bash
grep -nEiw 'only|never|always|every|all|each|nobody|nothing|cannot|must|same|[0-9]+' .codebook/chapters/*.md
```

Look each one up in the code, several in one search. Correct it, or take it out. The usual sources of
mistakes are your memory, a note, a README, a name that promises more than the code does, and a package that decides something behind the
project's back: who passes every policy, how a job is retried, who gets an email. For those, read the package.

**Run every command** you tell the reader to run, on a copy when it changes something. If you could not, say so to the owner, not in the
book.

## Update

1. `check` lists `reread` chapters. Look at the new code, and read the whole chapter: the sentence that is now wrong may be elsewhere.
2. Correct it, or see that it still holds. Only then `confirm`. Confirming unread makes the book lie.
3. `book.json` has no `type`? Add it, as in "A new book".
4. A note: the code decides what is true, the note says why. It usually becomes a paragraph in an existing chapter. Then add
   `chapter: its-name` to the top of the note.

## Style

- What it is for, before how it works. One idea in each paragraph. Short sentences, plain English.
- **Every sentence must change what the reader does or understands.** Delete introductions, summaries of what comes, praise ("robust",
  "powerful"), and anything the code beside it says already.
- Be exact: "after 24 hours or 50 MB", not "after some time".
- Give the reason and what was given up. If nobody knows it, say "not known".
- `focus` marks only the lines you talk about.
- Do not name people. Where the reader needs somebody: "ask one of the seniors".
- No secrets, `.env` values, real addresses or personal data. The book is committed.

## Questions

One or two in a chapter, where a wrong idea does harm. Ask what somebody must know to **change** the code: where a thing is done, or what
happens when. The chapter holds the answer. Wrong answers are believable, equally long, and wrong beyond doubt: take real neighbours in the
code or what a newcomer would assume. No numbers, no trivia.

## Done

`check` shows no `wrong` or `reread`, and each `look at` is dealt with. `build` has made `lock.json`, which is committed with the book: without it nobody notices
when the code changes. In a package, `.gitattributes` has `/.codebook export-ignore`. You opened the pages, wide and narrow. Tell the owner what you
could not find out, and anything surprising that you found in their code.
