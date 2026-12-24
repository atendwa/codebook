---
title: What runs by itself
summary: Commands, the schedule and jobs.
kind: reference
---

## Commands

```list
of: commands
shop:close-day: Safe to run twice for the same date. Run it by hand when the night was missed.
```

## Schedule

```list
of: schedule
```

## Jobs, observers and listeners

```list
of: jobs
SendOrderToKitchen: Needs a queue worker. Without one, orders are paid and nobody cooks.
```

```list
of: observers
OrderObserver: Sends an order to the kitchen the moment it is paid.
```

```list
of: listeners
```

## Packages

```list
of: packages
laravel/horizon: Watches the queue, at `/horizon`.
```
