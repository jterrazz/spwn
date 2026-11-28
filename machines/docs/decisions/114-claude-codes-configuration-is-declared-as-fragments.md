# ADR-114: Claude Code's configuration is declared as fragments

**Status:** Proposed
**Date:** 2026-11-28

A machine made from a Machinefile should reach a working Claude Code with no gesture from its owner but signing in: the hooks its agents rely on, the apps those hooks run, and nothing that phones home unasked. This record decides which of Claude Code's files Machines writes into, what it writes, what it never touches, and what is left to a person. The merge itself is [ADR-110](110-a-fragment-is-merged-into-a-file-the-owner-keeps-and-taken-back-by-its-record.md)'s; the packages are [Settings](../reference/settings.md#the-packages)'.

## Context

Claude Code reads its user settings from `~/.claude/settings.json`, strict JSON, and writes that file itself when its owner saves a setting ([Claude Code settings](https://code.claude.com/docs/en/settings.md)). Its other file, `~/.claude.json`, holds the account, the MCP servers of user scope and per-project state, and Claude Code rewrites it while it runs ([Claude Code MCP](https://code.claude.com/docs/en/mcp.md)). Hooks are a list per event in `settings.json`, each group a matcher and its handlers, and entries from every level are merged ([Claude Code hooks](https://code.claude.com/docs/en/hooks.md)).

The apps that hook into Claude Code each ship an installer that writes these files, and each installer also offers to route Claude Code's requests through a local proxy of its own (`env.ANTHROPIC_BASE_URL`): rtk's `rtk init -g` at v1.2.1 among them.

## Decision

- **Only `~/.claude/settings.json`, and only by merge.** A Claude Code hook is a fragment of that file, merged by its record, under the setting of the app whose command it runs, which `requires` that app and is applied right after the app's install, by its `then`. It is written only where Claude Code is installed: `~/.claude/settings.json` is a file `claude`'s disk declares, and a setting's file another app declares is written only where that app is ([Catalog](../reference/catalog.md#package-keys)); elsewhere nothing is written, no `~/.claude/` is made, and the row says "claude is not here: nothing written; once it is, station settings apply rtk-claude-hook". The fragment is the exact entry the app's own installer writes, read from the source at a pinned tag, never written from its docs.
- **`rtk-claude-hook`** merges the one entry `rtk init -g` adds at v1.2.1: on `PreToolUse`, matcher `Bash`, the command `rtk hook claude`. Nothing else of that init is taken: not `RTK.md` and its `@RTK.md` line in `~/.claude/CLAUDE.md`, not the `filters.toml` template, not the backup, and never the proxy.
- **caveman is dropped**, on the owner's word of 2026-11-28: "ok caveman on delete". Its app (`caveman-cli`), its telemetry setting and their fragment left the catalogue; no package of caveman's is declared.
- **No baseline of Claude Code keys.** Every documented key that changes Claude Code's behaviour (model, permissions, attribution, retention, Claude Code's own telemetry) is its owner's choice; `$schema` changes nothing but an editor's completion. A Machinefile that wants one declares its own fragment.
- **No MCP server is declared.** A server of user scope lives only in `~/.claude.json`, a file Claude Code rewrites as it runs, which a merge would race; `claude mcp add --scope user` writes the same file, needs Claude Code installed and signed in, and has no record off could take back. An MCP app stays an app (`playwright-mcp`), its server added by its owner.
- **Never touched:** `~/.claude.json`, the account and its sign-in, permissions, the model, `CLAUDE.md` and every Markdown file of `~/.claude/`.

## Supply chain

- rtk's hook is v1.2.1's, read from its source; the shipped binary links `rtk-engine`, licensed BUSL-1.1, by default (the `rtk` crate itself is Apache-2.0: [Cargo.toml at v1.2.1](https://github.com/rtk-ai/rtk/blob/v1.2.1/Cargo.toml)).

## Consequences

- A Machinefile that lists `rtk` gets its hook on the first apply, before any session runs; signing in to Claude Code stays a person's gesture.
- Off takes back the entry and the values Machines merged, and nothing it did not write. It cannot take back what the apps write themselves afterwards: a later `rtk init -g` sees the entry and adds none, but writes `RTK.md`, the `@RTK.md` line and the backup.
- Claude Code may rewrite `settings.json` between two applies; the merge reads the file it replaces and keeps what it finds, so an entry Claude Code dropped is merged again on the next apply.
- A value of the owner's where a fragment sets another (a `hooks` that is no object) is kept and never read as applied: the row says "not applied", what remains true, and that the value is his to change or to leave; a bare apply leaves it out, as no apply changes it.
- An owner who deletes the hook entry gets it back at the next apply; `station settings off rtk-claude-hook` takes it back for good.
- `station apps remove rtk`, or `claude`, takes the entry back with the app, whatever the setting's row reads, and never changes its Off here, so it is written again by rtk's reinstall, whose `then` applies it unless its owner turned it off here (the row then says "off here, your choice: nothing written; station settings apply rtk-claude-hook"), and after Claude Code's by `station settings apply rtk-claude-hook` alone, which the row names: an app's install runs only its own `then`, and nothing at install knows the setting is wanted, since a Machinefile's settings are read by its own apply ([Settings](../reference/settings.md)). `station apps install rtk claude` writes it in either order: each app's `then` runs once every app of the run is installed. An rtk removed outside Machines leaves the entry behind, and Claude Code reports a hook error on each Bash call while it goes on (by its hooks page, not by a run); `station settings off rtk-claude-hook` takes it back.
- Known limit, measured 2026-11-28: `rtk hook claude` (rtk 1.2.1) rewrites every Bash command, ssh included (`rtk ssh …`), and a 400-line remote output came back as 202 lines, its exit code intact; `rtk config` offers no exclusion, so a session that reads gate logs over ssh loses lines with the shipped hook. Proposed, not built: a wrapper hook that leaves `ssh`, `scp` and `rsync` untouched and hands every other command to `rtk hook claude`.
- Left open: an AI category of settings, which would move the wire's closed list; rtk's awareness text as a whole file under `~/.claude/rules/`.
- Not proven: no Claude Code session has read these settings yet; the first machine made from such a Machinefile will.
