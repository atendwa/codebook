---
name: writing-codebook
description: Write or update a Codebook, the book of a project in .codebook that is checked against its code. Two modes - documentation (short, lets somebody new or somebody coming back find their way in the project, with what runs by itself, the traps and where to continue) and learn (in depth, teaches a language or a concept from the code). Use when asked to document a project, for a handover, onboarding guide, codebook or workbook, to write or update a chapter, to turn notes into chapters, to teach a concept from the code, to write quiz questions about a project, or after the code of a chapter changed.
---

# Writing a Codebook

A book is the folder `.codebook/` in a project: `book.json` and one Markdown file for each chapter. A program checks it against the
code and shows it as a website. Read [format.md](format.md) first.

**Programs supply facts, you supply explanations.** Never type code from the project, a signature, a line number, a list of classes or
"this is called by" into a chapter. Name the symbol or the kind of thing, and the build puts in what is really there.

## Choose the mode first

| | `documentation` | `learn` |
|---|---|---|
| The reader | Can already program. Is new to the project, or comes back to it after months | Somebody who wants to understand a language, a concept or one part deeply |
| The question | Where do I start, what can hurt me, where is what? | How does this work, and why? |
| Depth | A summary. The code is where the reader goes next | As deep as the subject needs |
| Size | 6 to 10 chapters, each read in about 3 minutes | 10 to 20 chapters, each about one idea |
| Instructions | [documentation.md](documentation.md) | [learn.md](learn.md) |

Both are documentation. `learn` only goes deeper. Take `documentation` unless somebody says what they want to learn. If you cannot tell,
ask that one question. Put the mode in `book.json`, then read **only** the file of that mode and follow it.

## The commands

In a Laravel project with the package `atendwa/codebook` it is `php artisan codebook ...`. Anywhere else it is `codebook ...`, from the
owner's Codebook project.

| Command | Gives |
|---|---|
| `facts` | Every command, scheduled task, job, observer, listener, package and more, with where it is. **Start here** |
| `gaps` | Large or much used code that no chapter shows |
| `check` | What is not true any more, and in documentation, what is not mentioned |
| `build` | The pages. In Laravel they are at `/dev/codebook` |
| `confirm chapter-name` | Says you read this chapter again and it is right |

## Start a book

1. Run `facts`, in each repository when there are several. Read the README, the notes in `.codebook/notes`, the entry points and `git log`.
2. Propose the parts and chapters, one line each, and **wait for approval**.
3. Write `book.json` and the first two chapters. Run `check`, and let the owner read them before you write the rest.

Ask the owner what only they know, all questions in one message: what breaks, what is half finished, what they would do differently,
who to call. Do not ask what the code can tell you.

## Turn notes into chapters

`check` lists the notes that wait. The note gives the reasons, the code gives the truth. When they disagree, ask. Most notes become a
paragraph in a chapter that exists, not a new chapter. Then put `chapter: its-name` at the top of the note so that it stops waiting.

## Bring chapters up to date

1. `check` lists what changed, and the page itself shows the old and the new code.
2. Read the new code **and** the whole chapter. Correct the text, or see that it still holds.
3. Only then `confirm` it. Confirming without reading makes the book lie, which is worse than having none.

## Ask questions

A few at the end of a chapter. Together they are the test in "Test yourself". Ask what somebody needs in order to **change** the code
safely:

- **Where**: "You want to change how a report is signed. Which class is it?" Answer with code names.
- **What**: show a function and ask what it does.
- **What happens when**: "The same report arrives twice. What happens?"

Every wrong answer must be believable, as long as the others, and wrong beyond doubt. Take them from real neighbours in the code or from
what a newcomer would assume. No numbers and no trivia. The chapter must hold the answer.

## How to write, in both modes

- What it is for, before how it works. One idea in each paragraph. Short sentences, plain English.
- Explain **why**, and what was given up. The code already says what.
- Never guess a reason. If the code, its history and the notes do not say, write that it is not known, or ask.
- Let `focus` mark only the lines you talk about. When everything is marked, nothing is.
- Never write secrets, `.env` values, real addresses or personal data. Name the setting, and say who can give the value.

## Before you say it is done

- `check` ends with no `wrong` and no `reread`, and you dealt with each `look at` or can say why it may stay.
- You opened the pages and looked at them.
- Every claim about the code was checked against the code, not against a note or your memory.
- You told the owner what you could not find out.
