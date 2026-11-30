# ADR-015: An extension changes the home of This Mac through the door alone, and a move loses no file

**Status:** Proposed
**Date:** 2026-11-30

## Context

Storage erases what a plugin keeps and moves a folder a tool left at the root of a home. An extension reached a machine only by running a program on it, so an erase would have been an `rm -rf` built from a typed name, with nothing between it and a link out of the home. The files door of the core, `core/engine/system`, already followed no link and held a file to the sum it was read with, but it removed one file at a time, read whole, up to 64 MiB: no fit for a cache of gigabytes. Every machine but This Mac is the released Spwn's until the swap, and nothing of its tree may change before it.

## Decision

The door gains two acts on a folder, and an extension reaches them through one new concept of the API, `Machine.Home`, which also reads a whole path a program answered below the home.

- `Erase` takes a folder whole or nothing: it surveys the folder first, refuses a folder on another disk, and removes a link as a name, never what it leads to.
- `Move` loses no file. It surveys the source and refuses a link, a file of two names, anything but a file or a folder, and another disk, before any copy. It copies into a temporary folder beside the destination, holds each copy to the sum of its source, lands by an exclusive rename, and only then removes the source, each file only if its sum is still the one copied. A move interrupted before it lands leaves the source whole.
- `Machine.Home` answers the home of This Mac through that door, for an extension granted `host-files`; every other machine answers `extension.no-home`.
- What an extension may erase is its own table, typed by a plugin's name and never by a path, and that table names none of the released Spwn's folders and none of the roots the system gives a program: rules K-05 and M-05 refuse a file that does.
- What an extension may move is the folder of its own table a plugin left, and the place it lands at is never named by the extension: the tool says where it keeps that folder now (`npm config get cache`), and `Home.Within` reads that whole path below the home, or refuses it. So K-05 holds whole: no file of this tree names a folder of the roots the system gives, and a tool that still keeps its folder where it is has nothing to move.
- An erase and a move ask for a name typed again, `--confirm <name>`; `--yes` answers nothing.

## Consequences

- The API is 20. An extension that never asks for the home is unchanged.
- A move follows the tool's settings and never writes one: a tool whose settings were never moved has nothing to move. The door refuses onto anything, including a cache the same tool rebuilt there, where ADR-006 dropped that copy.
- A move runs one program of the tool on This Mac before anything changes, so a tool that is not installed answers `storage.unsaid` and nothing moves.
- A move holds both copies at once until it lands, so it needs the free space of the folder it moves.
- The door's acts are proved once, by the suite every door passes and by the hazards only a real folder holds, so an extension proves its table and its refusals and never its own file walk.
