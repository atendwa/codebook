---
title: Paying an order
summary: Nothing calls the kitchen directly. Saving the order does.
---

The controller only sets `paid_at`. The observer notices.

```codebook
show: app/Observers/OrderObserver.php#OrderObserver.updated
focus: SendOrderToKitchen::dispatch
```

> [!careful]
> An update without a model, such as `Order::query()->update()`, skips observers. The kitchen then hears nothing.

```quiz
ask: You mark orders as paid with one query. What happens in the kitchen?
right: Nothing, because observers do not run for it
wrong: Each order arrives as usual
wrong: Only the last order arrives
why: `OrderObserver.updated` runs when a model is saved, not for a query.
```
