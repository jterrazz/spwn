# ADR-015: An extension changes the home of This Mac through the door alone, and a move loses no file

**Status:** Proposed
**Date:** 2026-11-30

Supersedes [ADR-006](006-a-move-of-your-files-is-planned-whole.md).

## Context

Storage erases what a plugin keeps and moves a folder a tool left at the root of a home. Done by running programs, an erase would be an `rm -rf` built from a typed name, with nothing between it and a link out of the home, and a move could leave part of a folder behind or write over the only copy you have.

## Decision

An extension granted `host-files` reaches the home of This Mac through one concept of the API, `Machine.Home`, and the files door of `packages/core/engine/system` behind it. Every other machine answers `extension.no-home`.

- An erase takes a folder whole or nothing. It judges the folder through the descriptor it holds, refuses a folder on another disk or a file of another account, renames it away from its name, then empties it. A link is removed as a name, never what it leads to.
- A move loses no file. It surveys the source and refuses a link, a file of two names, anything but a file or a folder, and another disk, before any copy. It copies into a temporary folder beside the destination, holds each copy to the sum of its source, lands by an exclusive rename, and only then removes the source, each file only if its sum is still the one copied.
- A move is planned whole and said before it is made: from where, to where. An erase and a move ask for a name typed again, `--confirm <name>`. `--yes` answers nothing.
- A destination that holds something refuses the whole move, a cache included. What is there may be the only copy you have.
- What an extension may erase is its own table, typed by a plugin's name and never by a path. Rules K-05 and M-05 refuse a table that names a root the system gives a program.
- The place a move lands at is never named by the extension: the tool's own settings say it, read from their file through the door (`cache` of `.npmrc`), with no program run. Asking npm would make the very folder it names. Settings that name no place keep the folder where it is.
- The home never changes a folder another program keeps in it. A place inside one is refused as `extension.claimed`, judged by each folder's device and number up to the root, so neither a link nor another spelling reaches one.

## Consequences

- A move never writes a tool's settings. A tool whose settings name no other place has nothing to move.
- npm also reads `npm_config_cache` from its environment, which the move does not read.
- A move holds both copies until it lands, so it needs the free space of the folder it moves. One interrupted before it lands leaves the source whole.
- The door's acts are proved once. An extension proves its table and its refusals, never a file walk of its own.
