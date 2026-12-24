# Documentation

The reader has a task in this project and does not know it, or no longer does: a new developer, the next owner, or the person who wrote
it, a year later. Nobody is there to ask. The book is a map and a list of warnings. It does not replace reading the code: it says where
to begin, in which order to go on, and what cannot be seen by reading.

## What goes in

For each thing, ask: **could the reader break something, or lose a day, by not knowing this?**

| Answer | What to do |
|---|---|
| Yes | A section of its own, with the code that matters |
| No, but they will meet it | One line in a `list` |
| No | Leave it out. They will find it in the code when they need it |

Never go through every class or feature. A large project does not get a longer book, it gets more left out. Features that work the same
way get **one** explanation of the pattern, one good example, and a `list` or a sentence that names the rest.

## The chapters

Use these as a start. Merge the small ones, and leave out what the project does not have.

1. **What it is.** Who uses it, for what, and the five or six words of the business that the code uses. One screen.
2. **Run it here.** From a clean computer to a page that works. **Do it yourself** on a copy, and write what really happened. Also how to
   run the tests, and how it reaches production.
3. **The lay of the land.** A `map` of the main folder, and one line about each part: what it is for, and how much it matters.
4. **The one journey.** Follow the most important thing the project does from start to end with `step`. Whoever knows this path can
   place everything else.
5. **What runs by itself.** Commands, the schedule, jobs, observers and listeners. See below. In Laravel, also run `php artisan
   schedule:list`: packages add tasks that `facts` cannot see.
6. **What it depends on.** Packages that shape the code, and other systems: what for, what happens when they are down. Do not name
   people: where the reader needs somebody, write "ask one of the seniors". The book lives in the repository for years.
7. **Traps.** What looks wrong and is right, what looks right and is wrong, what must happen in a certain order.
8. **Where to continue.** What is half done, known problems, and what the people who know it would do next. End with a first small task
   that is safe, and touches the usual path.

Put 1 to 4 in a part called "Start here", so that the order on the page is the order to read.

## What runs by itself is never left out

A newcomer finds a page by clicking on it. Nobody finds an observer that way. So this is complete, and the program sees to it: use a
`list` for commands, schedule, jobs, observers, listeners and packages. `check` says when one is not mentioned.

In the list, write a note only when it says **more than the name and the description do**:

- What happens when it does not run, runs twice, or runs late.
- Whether it may be run by hand, and when somebody would.
- What it needs: a queue worker, a VPN, another system.
- For an observer: what surprises, such as "sends mail each time an order is saved".
- For a package: which part of the project depends on it, and any way it is used that its manual does not describe.

The rest shows with its own description, folded away. When `check` says there is no word about something, read it and add the line.

## A project of several programs

Such as a website and the program that sends data to it. Write **one** book when they are useless without each other. Put it in the
repository that people open first, and set `root` in `book.json` to the folder that holds them all.

- "What it is" and "The one journey" cover all of them together. The journey crosses the border, so that the reader sees both sides of it.
- Then a part for each program, with its own lay of the land.
- What they agreed on (the format of messages, versions, who may call whom) gets a chapter of its own: it breaks most easily,
  because a change on one side looks complete.
- Say in the README which folders must be next to each other, with their names.

## Size

- At most three pieces of code in a chapter, and about 700 words. `check` says when it is more.
- A chapter that keeps growing hides two. Or it explains what the reader could read in the code: link to it and stop.
- One or two questions in each chapter where a wrong idea would do harm.

## The last test

Read it as the newcomer, and once more as somebody with ten minutes before a repair. After the first four chapters, could you find where to fix a wrong total? After the last, would you know what
not to touch on the first day?
