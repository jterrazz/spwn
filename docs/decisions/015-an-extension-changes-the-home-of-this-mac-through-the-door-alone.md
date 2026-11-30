# ADR-015: An extension changes the home of This Mac through the door alone, and a move loses no file

**Status:** Proposed
**Date:** 2026-11-30

## Context

Storage erases what a plugin keeps and moves a folder a tool left at the root of a home. An extension reached a machine only by running a program on it, so an erase would have been an `rm -rf` built from a typed name, with nothing between it and a link out of the home. The files door of the core, `core/engine/system`, already followed no link and held a file to the sum it was read with, but it removed one file at a time, read whole, up to 64 MiB: no fit for a cache of gigabytes. Every machine but This Mac is the released Spwn's until the swap, and nothing of its tree may change before it.

## Decision

The door gains two acts on a folder and one read of where a name lies, and an extension reaches them through one new concept of the API, `Machine.Home`, which also reads a small file of the home and a whole path below it.

- `Erase` takes a folder whole or nothing, and it is the door's `Discard`, so a folder goes by one path under one rule: it judges the folder first through the descriptor it holds, refuses a folder on another disk or a file of another account, renames the folder away from its name, then empties it through that descriptor, and removes a link as a name, never what it leads to. A failure midway leaves nothing at the folder's name.
- `Move` loses no file. It surveys the source and refuses a link, a file of two names, anything but a file or a folder, and another disk, before any copy. It copies into a temporary folder beside the destination, holds each copy to the sum of its source, lands by an exclusive rename, and only then removes the source, each file only if its sum is still the one copied. A move interrupted before it lands leaves the source whole.
- `Machine.Home` answers the home of This Mac through that door, for an extension granted `host-files`; every other machine answers `extension.no-home`.
- What an extension may erase is its own table, typed by a plugin's name and never by a path, and that table names none of the released Spwn's folders and none of the roots the system gives a program: rules K-05 and M-05 refuse a file that does.
- What an extension may move is the folder of its own table a plugin left, and the place it lands at is never named by the extension: the tool's own settings say where it keeps that folder now, read from their file in the home through the door (`Home.Read`, the `cache=` of `.npmrc`), with no program run. A `~/` value is read below the home and a whole one by `Home.Within`; any other is refused, and settings that name no place keep the folder where it is.
- The home never changes a folder another program keeps in it, the released Spwn's first. A folder beside the program's own leaf in the root of state names a program, and its folder of that name in each root the system gives is its own. `Home.Within` refuses a place inside one as `extension.claimed`, and so do `Make`, `Erase` and `Move`, so a `~/` value is held to the rule too. The door's `Under` judges it by each folder's device and number, from the deepest folder of the way that is there up to the root, never by a name, so neither a link nor another spelling reaches one. So K-05 holds whole: the table names the tool's file of settings and its key, never a destination, and no file of this tree names a folder of the roots the system gives.
- Of the two ways to learn the place, the move reads the settings rather than runs the tool and undoes its trace. Asking where something lives must leave the machine as it found it, and every run of `npm config get cache` makes the cache folder it names, even with `--logs-max=0` (npm 11.19.1, Ubuntu 24.04, 2026-11-30), so a move that asked npm would always find its destination taken. Reading runs no program, makes nothing and costs one small read. The rule read is the one the npm model in `specs/systems` answers by, held to cases run against the real npm.
- An erase and a move ask for a name typed again, `--confirm <name>`; `--yes` answers nothing.

## Consequences

- The API is 23. An extension that never asks for the home is unchanged.
- A move follows the tool's settings and never writes one: a tool whose settings were never moved has nothing to move. The door refuses onto anything, including a cache the same tool rebuilt there, where ADR-006 dropped that copy.
- A move runs no program: it follows the tool's settings file alone. npm also reads `npm_config_cache` from its environment, which the move does not read: the environment of a shell npm runs in is not the engine's, and no brick reads an environment. A cache set that way leaves the folder where it is, since the settings name no place, and nothing moves.
- A move holds both copies at once until it lands, so it needs the free space of the folder it moves.
- The door's acts are proved once, by the suite every door passes and by the hazards only a real folder holds, so an extension proves its table and its refusals and never its own file walk.
