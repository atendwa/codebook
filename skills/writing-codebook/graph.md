# A graph of a large project

[graphify](https://pypi.org/project/graphifyy/) reads the code into a graph that you can ask who uses what. It is optional. Use it when `command -v graphify` finds it
and the project has more than about 500 source files. In a smaller one, `facts` and a search are quicker. Do not install it unasked.

## Make it

Only on this computer, without a language model:

1. `graphify-out` must be in `.gitignore`. If it is not, work on a copy of the project instead of changing the file.
2. Leave out what nobody wrote by hand, or the graph is mostly minified JavaScript. In `.graphifyignore`:

   ```text
   public/
   build/
   *.min.js
   ```

3. `graphify update .` takes seconds in a small project and about half a minute with 1,500 files. Run it again before you ask, when the code changed.

**Not `/graphify` and not `graphify extract`** without asking the owner: those send documents to a language model, and cost a lot.

## Ask it

| Question | Command |
|---|---|
| What is everything built around? | `graphify god-nodes --top 15` |
| Who uses this class? What breaks when I change it? | `graphify affected Name --depth 1` |
| What is in it, and around it? | `graphify explain Name` |
| How are these two connected? | `graphify path A B` |

Give exact names of classes. `graphify query "a whole question"` returns many loose names and is rarely worth reading.

## What it does not know

It sees names in code. It does not see what is connected by text or by the framework: a route, a job in the schedule, a container binding, an event name, or a call from
Dart to Kotlin. `facts` has most of those. It also says nothing about when or why. So it tells you **where to read**, and is never the proof of a sentence in the book.
Look that up in the code itself.
