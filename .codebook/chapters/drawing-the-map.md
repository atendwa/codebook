---
title: Drawing the map
summary: Putting folders in layers, also when they go in circles.
kind: feature
needs: [certain-and-possible]
---

The map of a project shows which folder uses which. Every arrow should point down: then the top is where a request comes in, and the
bottom is what everything rests on.

## What counts as a use

[packagesOf](engine/book.js#packagesOf) joins the uses of all symbols to uses between folders. It takes only the certain ones. A guess would
draw a line between two folders that have nothing to do with each other. With more than sixteen folders, only the top ones are drawn.

## Layers

```codebook
show: engine/map.js#layers
focus: const together
focus: 1 + below(each)
focus: rows[index].sort
```

A folder stands one step above the highest folder it uses. That sentence is the line with `1 + below(each)`: the function asks the same
question about everything below, and remembers the answers in `depth`.

It would never end if two folders use each other, which is common in Laravel: models use policies, and policies use models. So folders that can reach
each other count as `together` and share a row.

Last, each row is sorted. A folder moves near the middle of those that use it, which keeps lines short. It is not the best drawing
possible: finding that takes far longer, and nobody would see the difference with twelve boxes.

```quiz
ask: `Models` uses `Support`, and `Support` uses `Models`. Where are they on the map?
right: On the same row
wrong: `Models` above, because it comes first in the alphabet
wrong: Not on the map, because a circle cannot be drawn
why: Folders that can reach each other share a level. Without that rule the search for their depth would never end.
```
