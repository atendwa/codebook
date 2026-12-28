# Mode: documentation

The reader can program, has a task, and nobody to ask: a new developer, or the author a year later. Give a map and warnings, not a tour.

**The test for everything:** could the reader break something, or lose a day, by not knowing this?
Yes: a section, with the code that matters. No, but they will meet it: a line in a `list`. No: leave it out.

A large project does not get a longer book, it gets more left out. Features that work alike get one explanation of the pattern, one good
example, and a sentence that names the rest.

## Chapters

Each at most 700 words and three pieces of code. How many follows from what there is to know, not from the list below:

| Project | Chapters |
|---|---|
| A small package, or a thin service | 2 to 5: what it is, with how to run it, the one journey, traps, releasing |
| An application, or a package with several features | 6 to 14 |

Merge small ones, leave out what the project does not have. Put 1 to 4 in the
part "Start here".

1. **What it is.** Who uses it, for what, the words of the business that the code uses, and rules that must never be broken.
2. **Run it here.** From a clean computer to a working page, tried on a copy. The tests, and how long they take.
3. **The one journey.** The most important thing it does, from start to end, with `step`. Everything else hangs on this path.
4. **The lay of the land.** A `map`, and for each main folder: you go there to change what?
5. **What runs by itself.** See below.
6. **What it depends on.** Packages that shape the code, other systems, and what the user or caller gets when each is away. A table of
   "it does this, you get that" says it best.
7. **Traps.** Who gets in without being asked. Looks right and does nothing. Looks wrong and is right. Must happen in a certain order.
8. **Getting it out.** How a change reaches production, and how to undo it.
9. **Where to continue.** Half done, known problems, what could be next, and a first small task that is safe and touches the usual path.

## What runs by itself is complete

Nobody finds an observer by clicking. Use a `list` for commands, schedule, jobs, observers, listeners and packages: `check` reports any
that is missing. In an Android app add `android` and `permissions`. In Laravel also run `php artisan schedule:list`, because packages add tasks that `facts` cannot see.

Write a note only when it says more than the name: what happens when it does not run, runs twice or late; whether to run it by hand; what
it needs (a worker, a VPN); what surprises ("sends mail each time an order is saved"). The rest is folded away with its own description.

## Several programs in one book

When they are useless apart, such as a site and the program that feeds it. Put the book in the repository that people open first, and set
`root` in `book.json` to the folder that holds them all.

- The first part covers them together, and the journey crosses the border.
- Then a part for each, with its own lay of the land.
- What they agreed on (messages, versions, order of release) gets a chapter. It breaks most, because a change on one side looks complete.
- The README says which folders must be next to each other.

## Last test

With only the first part read, could you find where to fix a wrong total? After the last chapter, do you know what not to touch on the first
day?
