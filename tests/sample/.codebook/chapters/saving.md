---
title: Saving
summary: How it is saved.
teaches: [pointer-receiver]
---

First.

```codebook
show: store/store.go#Store.Save
focus: os.WriteFile
```

Then `<script>alert(1)</script>` and <img src=x onerror=alert(1)>.

> [!laravel]
> Like `Storage::put()`.

```quiz
ask: Which method saves?
right: store/store.go#Store.Save
wrong: store/store.go#limit
wrong: Nobody <b>knows</b>
why: See `Store.Save`.
```
