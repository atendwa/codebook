---
title: Why it is like this
summary: The choices behind the design, and what each one costs.
kind: decision
---

| Choice | Instead of | Because | It costs |
|---|---|---|---|
| No AI in the engine | A tool that writes the text as well | The same input gives the same book, nothing leaves the computer, and there is no bill | Somebody must write: you, or the agent that is in the project anyway |
| Chapters in the repository | A wiki, or a database | They change in the same commit as the code, and are reviewed with it | Whoever cannot use Git cannot write |
| Node for the engine | PHP | tree-sitter and Shiki run there, for every language | Laravel must start a second program |
| Reading only | Asking the running application | Works for any project, also a broken one or one in Go | It does not see what packages add |
| A mistake stops the book | A warning at the bottom | A warning is read once. A missing page gets repaired | One wrong name hides the book until it is corrected |
| Plain HTML | A framework | Nothing to update, nothing that goes out of date | Escaping is up to us |

## Two rules that decide the small things

**Say less rather than something wrong.** More than three candidates: no link. A guess: not on the map. An unknown name in a chapter: an error.

**Do the work once, when it is needed.** Colours are kept by the hash of their text, pages until a file changes, and the browser builds "Used
by" only when somebody asks.

## Known limits

- The timing of `Schedule::daily()->group(...)` is not carried to the tasks in the group. The list says "timing is set around it".
- The comparison of old and new code gets slow with thousands of lines. See [difference](engine/render.js#difference).
- `finds` runs in every language it fits, and cannot be limited to one.
- TypeScript, Vue and Blade can only be shown whole.

```quiz
ask: Why does a chapter with a wrong name not simply leave that piece out?
right: A small gap would be ignored, and a missing page gets repaired
wrong: The page cannot be drawn without all of its code
wrong: The engine stops at the first mistake it finds
why: The engine goes on and reports everything. Not showing the book is a choice.
```
