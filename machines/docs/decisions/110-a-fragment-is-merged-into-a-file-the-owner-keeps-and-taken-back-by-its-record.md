# ADR-110: A fragment is merged into a file the owner keeps, and taken back by its record

**Status:** Proposed
**Date:** 2026-11-28

A setting's `file` method could write a file whole or, declared but unread, as a block. A setting that must add a hook or a few values to a file another app owns (an editor's `settings.json`, an agent's hooks) had no way to do it without taking the whole file. This record decides how Machines writes a fragment into such a file, what it keeps of the owner's, and how `settings off` takes the fragment back. The rules themselves are [Dotfiles](../reference/dotfiles.md#fragments)'s.

## Context

ADR-052's failure was a hook written into an agent's settings whose command was not installed: every run of the agent then failed on it. A fragment lands in a file the owner also edits, so off cannot compare the file with Machines' copy, as a whole file's does: it has to know which values are Machines', and whether he changed them since.

## Decision

Two modes beside `file`: `block`, the package block's marker scheme in a text file whose format reads a `#` line as a comment (an allow-list, below), and `merge`, a JSON fragment merged into a `.json` file.

### How a merge merges

Objects are merged key by key; into an array an element is appended only when no deep-equal element is there; a value of the owner's is never replaced, only left and said. The target is read as strict JSON and nothing else: a comment, a trailing comma, a key twice, no object at its top refuse the file by name and it is never rewritten. JSONC is not accepted, since writing it back without its comments would destroy the owner's text. Bounds: a target of 1 MiB, a fragment of 256 KiB, a depth of 32.

### What the encoder keeps

The tree is held in the file's own order with each key's and scalar's raw bytes, and written back in `JSON.stringify` layout with the file's indent unit and its line end, LF or CRLF. Only a file already in that layout round-trips byte for byte: off gives back the keys, their order, each key's and value's spelling, the indent unit, the line end and the last line end, and any other whitespace is laid out again on the first write. A file that mixes CRLF and LF is refused rather than converted, and so is a CRLF file for a block. An output equal to the input is not written.

### The record is the adapter's own

What a merge wrote (per setting and file: each JSON pointer and the digest of its canonical value, a block's digest, the file and folders Machines made) is kept in `merged.json` in station's state folder (`~/.local/state/station`, or where `XDG_STATE_HOME` puts it), beside the ledger and not in it. The ledger is the Machinefile family's store, and one store has one owner; the authorized-keys record set that precedent. Off removes a value only while its digest is the recorded one, and a container only when it is empty, of the very shape it made (an object, an array) and Machines made it: anything else at that pointer is the owner's.

The record alone decides what is taken back, by `settings off` and by the removal of an app that carries the setting: whatever it holds goes or is said, whatever the setting's row reads, Off here included, and a file the setting no longer declares included. A container or a file one setting made that still holds another setting's values passes to that setting's record, so the last to leave takes it back. The contract is held over every state by one table, `TestWhatMachinesWroteItTakesBackOverEveryState` (`apps/engine/wire/takeback_states_test.go`): fourteen states by five verbs.

A file of the owner's is replaced by his word alone. Where a setting writes a whole file, one that is there and is not what Machines recorded it last wrote is left by every write he did not name (an app's `then`, a bare apply, a Machinefile's apply, `init`, a move), which says so; `station settings apply <name>`, typed by him, replaces it. The check is the writer's own, not its callers': an Applier takes the word as a required argument that reads "no word" unless told, and an architecture rule (`owners-word`) holds that only that command sets it. A move has no exception: it rewrites the launcher of what it moved only when the file there is, byte for byte, a form Machines wrote before (the package's `earlier`), and otherwise leaves it and says so.

The record is the source of what Machines owes, the catalogue is not. What the record holds that the settings defined today do not account for, whatever the reason, is computed by one function and read by the settings list, a Machinefile's plan and drift, off and an app's removal: it is shown, it counts as drift, and `settings off <name>` takes it back by the record alone. A package that leaves the merge for a whole file has its old record taken back before the owner's named apply writes the file. An app's removal does not guess a tie no package states.

### Off here is the owner's to lift

A setting the owner turned off here is written again only by his own `station settings apply <name>`. An app's `then`, a bare apply, a Machinefile's apply and a move leave it unwritten and say so. A removal's take-back never changes the choice.

### The guard is `requires`

No new key: the package's existing `requires` is the guard. A setting in either fragment mode is written only where an app it requires is installed; a named apply elsewhere is refused with a sentence naming the app. A Machinefile installs the required app first, and a bare apply skips the setting, as before.

## Consequences

- Deleting `merged.json` makes off take back nothing: Machines' values stay as the owner's.
- An element of an array the owner edited cannot be told from one he deleted, so off leaves it and says both alike, under its array.
- A block goes only into a file known to read a `#` line as a comment, by an allow-list of extensions and names held in the catalog's code; a format outside it (Vim's, Lua's) takes no block until the list names it.
- A file a fragment makes lands by a hard link, so a fragment makes a file only on a volume that takes hard links; on one that refuses them (EPERM, ENOTSUP) the apply is refused in those words, nothing written.
- The guard checks the app is installed, not that the hook's command is on the PATH of the app that runs it.
- The next lot, which reads a source's own `files/`, must guarantee: `from` confined inside the source root with no link out (`os.Root`), bounds on mode `file`, the real-path and `othersOwn` checks extended to mode `file`, and consent or a deny-list for code-execution targets.
