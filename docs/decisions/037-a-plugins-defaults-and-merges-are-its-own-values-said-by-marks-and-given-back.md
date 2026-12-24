# ADR-037: A plugin's defaults and merges are its own values, said by marks and given back

**Status:** Proposed
**Date:** 2026-12-15

## Context

Beside a file and an include line ([ADR-036](036-a-plugins-files-are-placed-by-its-install-and-said-by-marks-on-the-machine.md)), a plugin may set a `default` of macOS and merge a JSON fragment into a file an agent reads. Both write into something you also write, so each needs a rule for what is yours, what is Spwn's, and what a removal gives back.

## Decision

1. **A default's value is its plugin's.** A plugin says `defaults:`, a list of `{ domain, key, type, value, restarts }`. A Machinefile chooses the plugin and writes no value. The plugin brick plans and places them with the plugin's install, beside its files, and takes them back with its removal.
2. **The closed lists are in the manifest.** `type` is `bool`, `int`, `float` or `string`, and `value` is text that fits it. `restarts` is `Dock`, `Finder`, `SystemUIServer` or `ControlCenter`. The domain is the user's own, in reverse-DNS form or `NSGlobalDomain`: `-currentHost`, any path, `com.apple.loginwindow`, `com.apple.security…` and `com.apple.TCC…` are refused when the manifest is read.
3. **A default is written over what the plan read and given back what it held.** The step holds the key to what the plan read, so a value you set in between stops it with nothing written. The first write keeps, in a mark in Spwn's folder of the home, the kind and text the key held before (or `none`), and the sha256 of what the key prints after the write. A key that still prints that is Spwn's: rewritten when the plugin changes, given back at the take-back. A key you set since is yours and left. A key holding an array, a dictionary, a date or bytes is never written. A key another plugin's mark names, or that a plugin before it in the same plan writes, is that plugin's: the later one is told and writes nothing.
4. **A restart is one shared step, by day only.** Every write that needs a process restarted uses that one step, shown in the plan after the writes, once per process. The night refuses a plan that holds one, `plugins.source-changed` or `settings.not-applied`, with a sentence that names the restart.
5. **A merge is by entries, yours first.** `merge-into` takes `~/.claude/settings.json` alone. Two objects merge by key, your key kept whatever the plugin says there. Two arrays are their union, your entries first in your order. The plan computes the entries to add and to take out against the file it read. The step holds the file to those entries alone, refuses a link, and lets `jq` apply exactly those, so several plugins of one plan merge into one file in turn. The mark says exactly the entries Spwn added, so a take-back removes those and no more. An entry you took out is not added back while the mark remembers it.
6. **The Dock is a setting with an effect, whose value is a document.** The key `settings` reads a text, a list or a map. The store's `dock` effect takes `{ apps: [...] }`, an app by its bundle's name or a spacer, and writes the Dock's apps whole once every app is found. It keeps the Dock as it was the first time, with the sha256 of the Dock's shape as Spwn wrote it, and its undo gives the Dock back only while that shape is unchanged.

## Consequences

- Your `~/.claude/settings.json` is written again by `jq` when an entry is added or taken out: every key and value of yours stays, your layout does not.
- A default's mark keeps the process its write restarts, so a taking back restarts it too.
- A setting only root can change is [ADR-038](038-an-admin-setting-is-an-effect-of-admin-steps-named-in-the-plan-and-run-by-day-through-its-one-authorization.md)'s.
