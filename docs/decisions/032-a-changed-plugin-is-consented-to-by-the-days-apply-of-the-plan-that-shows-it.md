# ADR-032: A changed plugin is consented to by the day's apply of the plan that shows it

**Status:** Proposed
**Date:** 2026-12-10

## Context

A record of the plugin brick keeps the sum of every byte of the plugin's file and of each file its settings take from the store. A plugin that changed since you installed it is new code, so it needs a new yes. Asking its name typed on each machine, for each plugin, after each update of a source, teaches people to type without reading.

## Decision

- A recorded plugin whose file, or a file it takes from the store, changed since its install is planned again by a Machinefile's key. Each of its steps says "changed since its install" and the plugin's whole sum now, so the plan's digest names those bytes.
- It runs only on the word given to the day's apply of that plan, `machinefile apply --seen <digest> --yes`. The code cannot tell a person from an agent there: both speak through the same `--yes`.
- The night never gives the word: there the plugin is `plugins.source-changed`, before anything of the key runs, its record kept byte for byte.
- A fetched body that is not the one its record ran, whether the plugin's file changed too or not, and a changed way of installing, refuse the whole plan. The refusal names the command that confirms the plugin again, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`.
- `plugins install` and `plugins update` of a named plugin refuse a changed one without that word. An update that names none leaves the changed plugin, says so, and moves the others.
- A plugin whose words alone changed (its `title`, its comments, a `summary`, the `fix` of a check) is not a changed plugin: they run nothing. A record keeps a second sum for it. A record without one takes any byte as a change.
- One rule for every source: the plan shows what will run, and its digest names those bytes. A copy of an address is pinned by a commit. A folder is read as it is ([ADR-050](050-a-folder-is-read-as-it-is.md)).

## Consequences

- After `sources update`, or once you save a file in an open folder, each machine's plan shows the changed plugins marked. A digest read before the change runs nothing (`machinefile.plan-changed`).
- A changed plugin never runs at night, and the other keys of the same file still do, from the new files.
- An installer that moves is an author nobody announced, so it keeps the name typed again.
