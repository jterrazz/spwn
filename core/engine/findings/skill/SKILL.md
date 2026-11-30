---
name: findings
description: What needs the owner: ranked, counted per scope, and cleared only from this Mac.
---

# findings

What needs the owner: ranked, counted per scope, and cleared only from this Mac.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## needs list

List what needs the owner on every machine that is there, ranked, and counted per machine.

```sh
spwn-next needs list
```

Usage: `spwn-next needs list [--json]`

When it fails:

- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `machines list` to read why, then list what needs you again.
