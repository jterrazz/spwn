# ADR-023: A key of the core carries out its own steps, through the one authorization of the plan

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

A Machinefile is a document of keys, and the core runs each key's steps itself, one by one: a step runs through the handle of the machine, and an admin step through the one port of root, asked once for the whole plan (ADR-011, ADR-016). The keys `plugins` and `settings` cannot be run that way. An install of a plugin writes its record before its manager runs and reads the machine again after (ADR-005). It refuses a plugin whose source changed until the owner names it again. On a Mac it runs a script confined. A setting writes its blocks through the door of a home, all or none, and keeps its value only once they landed. None of that is a step. Run as plain steps by the Machinefile, the same plugin would be installed with no record, and a removal could no longer be bounded by what Spwn installed.

Two answers were open:

- The Machinefile learns the record of a plugin and the blocks of a setting, which makes two owners of each.
- The key's owner carries out its own steps, the same act its own calls run, and the Machinefile keeps what is its own: the plan shown and its digest, the one authorization of root, and the record of what an apply brought.

## Decision

- A key may answer, in place of its plan and its removals, one prepared plan (`Key.Prepare`): the steps it shows, the removals of the items the core handed it, and the act (`Carry`) that carries out those steps and no other.
- The core shows, digests and asks root for those steps as for any key's. Once the plan is approved it hands the act, once, an `AsRoot`. `AsRoot` runs an admin step of that key only if the plan named it with its exact command, once for each time the plan named it, through the plan's one authorization. Any other step, a step run once more than shown, or every step when the plan named none, is refused. The steps it holds them to are the core's own copy, taken when the plan is read, so what the key still holds of them changes nothing once authorized.
- The core still bounds a removal. It hands the key only the items its record lists and the file no longer does. A removal the key answers of any other item refuses the key's whole plan, since the core cannot take one removal out of an act it does not run.
- Only a brick of the core gives such a key. The engine refuses an extension whose key does, so every step of an extension still runs through the core, one by one.
- The extension API rises to 26.

## Consequences

- `plugins` installs through the path of `plugins install` alone, and `settings` sets and takes back through `settings set` and `settings unset` alone. Each fact keeps one owner.
- A plugin whose source changed refuses the plan of the file. The owner names it again with `plugins install --confirm`, never by the file.
- A carried key's steps that are not admin steps are held to the owner's code, not to the core: the core sees their words in the plan, not their run.
