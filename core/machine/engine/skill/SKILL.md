---
name: engine
description: The Machine core as one thing, its bricks composed and the extensions it is handed held through the API.
---

# engine

The Machine core as one thing, its bricks composed and the extensions it is handed held through the API.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## engine extensions

List the extensions this build holds, and what each one adds.

```sh
spwn engine extensions
```

Usage: `spwn engine extensions [--json]`

## engine configuration

Read how the program runs: every key each unit declares, its value, and the variable that sets it.

```sh
spwn engine configuration
```

Usage: `spwn engine configuration [--json]`
