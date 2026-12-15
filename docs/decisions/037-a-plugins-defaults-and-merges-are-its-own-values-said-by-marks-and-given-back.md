# ADR-037: A plugin's defaults and merges are its own values, said by marks and given back

**Status:** Proposed
**Date:** 2026-12-15

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The setup architecture's 3.7 names three kinds of setting: a file, an include line, and a `default` of macOS (`{ domain, key, type, value, restarts }`), with a JSON fragment merged into `~/.claude/settings.json`-class files beside them, and the repo design v7 writes the Dock as `settings: dock: apps:` with `{ spacer: full | small }` items. Lot L4 placed files and include lines (ADR-036) and left the rest to lot L4b, whose open calls the orchestrator ruled on 2026-12-15 (`rework/DECISIONS.md`, "L4 split"; the L4b brief). This record says how those rulings are built.

## Decision

1. **A default's value is its plugin's.** A plugin of the store or of the fleet says `defaults:`, a list of `{ domain, key, type, value, restarts }`; a Machinefile chooses the plugin and writes no value. The plugin brick plans and places them with the plugin's install, beside its files, and takes them back with its removal.
2. **The closed lists are in the manifest.** `type` is `bool`, `int`, `float` or `string`; `value` is text that fits it (`true`/`false`, a number, one line). `restarts` is `Dock`, `Finder`, `SystemUIServer` or `ControlCenter`. The domain is the user's own, in reverse-DNS form or `NSGlobalDomain`: `-currentHost`, any path, `com.apple.loginwindow`, `com.apple.security…` and `com.apple.TCC…` are refused when the manifest is read.
3. **A default is written over what the plan read and given back what it held.** The plan reads each key with `defaults read-type` and `defaults read`; the step holds the key to that read, so a value he set in between stops it with nothing written. The first write keeps, in a mark in Spwn's folder of the home, the kind and text the key held before (or `none`); the mark then says the sha256 of what `defaults read` prints after the write. A key that still prints that is Spwn's: rewritten when the plugin changes, given back at the take-back (deleted where it held none). A key he set since is his and left; a key holding an array, a dictionary, a date or bytes is his and never written; a key another plugin's mark names is that plugin's.
4. **A restart is one shared step, by day only.** `core/plugin` gives `restarts(process)` and `restartOf(step)`: a default of a plugin and an effect of the store (the Dock) restart by that one step, shown in the plan after the writes, once per process. The night refuses a plan that holds one: the plugin brick through `consented` (a step's `daytime`), the setting key in its carry. Both answer with the existing `plugins.source-changed` / `settings.not-applied` codes and a sentence that names the restart; a code of its own is left for later.
5. **A merge is by entries, his first.** `merge-into` takes `~/.claude/settings.json` alone (a second path is a new record: nothing that runs code beyond that agent's own settings). Two objects merge by key, his key kept whatever ours says there; two arrays are their union, his entries first in his order, ours appended once. The plan computes the entries to add and to take out against the file it read, as the merges of plugins before it in the plan leave it; the step holds the file to those entries alone, never to its bytes (each entry it takes out still as Spwn added it, each place it adds to still absent or an array that lacks the entry), refuses a link, and lets `jq` apply exactly those entries, so several plugins of one plan merge into one file in turn. The mark says exactly the entries Spwn added, so a take-back removes those and no more; an entry he took out is not added back while the mark remembers it.
6. **The Dock is a setting with an effect, whose value is a document.** The key `settings` reads a text, or a list or a map; a list or a map reaches only a setting given by code, as its JSON with keys sorted. The store's `dock` effect takes `{ apps: [...] }`, an app by its bundle's name or a spacer as a map of its own, writes `com.apple.dock persistent-apps` whole once every app is found, keeps the Dock as it was the first time with the sha256 of the Dock's shape as Spwn wrote it (each item's kind and app), and its undo gives the Dock back only while that shape is unchanged: a Dock he changed since is his, and left.

## Consequences

- His `~/.claude/settings.json` is re-encoded by `jq` when an entry is added or taken out: every key and value of his stays, his layout does not.
- A taking back of a default whose plugin asked a restart does not restart the process (the mark keeps no restart); the value is read again at the process's next start.
- The root effects of 3.7 (`pmset`, `systemsetup`, the firewall) are not built by this record: they wait for their admin steps through the root port (ADR-011, repo ADR-035), owner asked and never at night.
