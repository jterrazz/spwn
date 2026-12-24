# ADR-033: No path is kept for a shape that is no longer written

**Status:** Proposed
**Date:** 2026-12-14

**Status note (2026-12-24):** the ledger of the memory has grown past its one release. See [the releases it knows](../../core/engine/memory/internal/domain/releases.ts).

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The owner ruled on 2026-12-14 (`rework/DECISIONS.md`, "answers to the 12 questions", ruling 3): "comme on a aucun user, tu peux supprimer toute ancienne logique, de tout et n'importe quoi. Et tout mettre sur une version unique." The tree carried three kinds of path that exist only for a shape nobody writes any more: hints that refuse a key that is gone with the words of the one that replaced it, a number on each API with a ledger of the rulings that raised it, and a ledger of seven releases of the memory with the six steps that bring each forward.

## Decision

Lot NO-COMPAT-1 deletes them, and nothing takes their place.

- A key a document does not have is refused as any unknown key, by its name and the nearest one. The schema library has no `retired`, no `Hint` and no `retired.<path>` obligation; `core/plugin/retired.ts`, rule S-14 and its fixtures are gone; so are the hints of a Machinefile's `prefer` and `deny` (`plugins.retired-key`), of the Library's `kit` and `kits`, of `vm.lifetime`, `vm.network` and `vm.resources`, and of the released program's preferences.
- A surface, `api.txt`, opens with its faces and carries no number line. `raised.txt`, the two API lines of `ceilings.txt`, the rule "rises by one with a ruling" and the generator's refusal of a change under an unchanged number are gone. A changed surface still fails `specs/architecture/surface` until `make generate` writes it again, and shows in the diff.
- The ledger of the memory is one release, `{ release: '0.1', stamp: 458718312 }`, with no step. The mechanism of ADR-030 stays as it is (a step, one transaction, the copy before): it is how a second release will move.

Left where they are, each for a named later lot: the constant `api` of `core/extension` with the `api:` line of every `extension.yaml` and `engine.judge` (NO-COMPAT-2, the judge by mark: [ADR-034](034-two-builds-are-told-apart-by-the-mark-of-the-extension-surface.md), proposed), the constant `api` of `core/plugin` (the Go's `API`, which the port's ledgers hold a twin of until ORACLE-OUT), `__legacy__/` and `specs/port/` (ORACLE-OUT).

## Consequences

- A memory at the head's stamp opens with every row as it was. A memory of any other stamp, the six earlier releases' included, is refused as `memory.other-shape` before anything is written, kept byte for byte, and offered the fresh start, which sets it aside and never removes it (`core/engine/memory/specs/memory/stamps`). So every memory the owner holds must be at the head's stamp before a build of this lot reaches it, or its records of the machines it made are set aside.
- A file written in an old shape is told its key is unknown, and no longer what to write instead.
- A change of an API's surface needs no ruling line and no number: the committed `api.txt` is the one record of it.
- A lot that moves the memory's shape appends a release with its step; this record does not settle whether, before 0.1 ships, it may restamp the one entry instead.
