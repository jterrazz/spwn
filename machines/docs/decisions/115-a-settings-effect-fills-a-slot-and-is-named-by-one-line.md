# ADR-115: A settings effect fills a slot, and is named by one line

**Status:** Proposed
**Date:** 2026-11-29

Machines is extended in two ways it never named: by data, a package document, and by code behind a keyed port, an Applier found by the kind of effect it writes. This record names the second for the settings family, as an experiment on one effect, and states the rule the experiment had to hold. The word for the concept is **extension**; the point a family publishes is a **slot**. There is no zone for extensions and no generic interface for them.

## Context

A package's `builtin:` key selects a procedure compiled into the program ([Catalog](../reference/catalog.md)). Adding one touched four places outside its adapter: a constant in `apps/engine/catalog/settings.go`, the list of procedures beside it, the appliers of `apps/engine/wire/settings.go`, and the fakes a world builds from that list. The dispatch also asked the list before it looked for an Applier, so the settings family, through the catalog it shares with every family, knew by name every procedure a station carries.

## Decision

- **The slot is `settings.effect`.** It is the family's keyed port: `contract.Appliers`, keyed by `Applier.Kind()`. The family finds an Applier by that key alone; a procedure no Applier answers is the one a newer catalog named, refused with `update station` as before.
- **What fills it is three things, and nothing else names it:** its adapter folder under `apps/engine/settings/adapter/`, which holds its key; its package document, which selects it by that key; one line in `effects()` of `apps/engine/wire/settings.go`.
- **A world fakes by key.** It builds each listed effect for its key alone and answers that key with a fake, so building one reads and runs nothing.
- **The family never names a filler.** A test of the composition reads the family's model, contract and calls, and the catalog's settings vocabulary, for the key of every listed effect, and expects none.
- **One suite per slot.** `settings/contract/contracttest` is the suite every filler passes; it holds an Applier to one key, by which its package selects it.
- **`git-signing` is the first filler.** The thirteen other procedures keep their constants until each is moved the same way; the package key stays `builtin:`.

## Consequences

- A new procedure costs its adapter folder, its package document and one line. A folder that runs a program no adapter runs yet also adds its row to the architecture's technology words, as every adapter of every family does.
- Deleting an effect's folder and its line leaves the rest of the settings family and the catalog unchanged, and the program builds; its package document then reads `update station`, as a document from a newer catalog does.
- A listed procedure with no Applier, which only a test bench could build, now reads `update station` where it read `no handler`.
- Not decided here: the same rule for the data-shaped effects (`touch`, `dotfile`, `git-aliases`, `shell`, `authorized-keys`), whose keys are keys of the package document's schema; `never-sleeps`, which the family and Awake both read by name; the rename of `builtin:` to `effect:`, which changes a key the owner's own package files may hold.
- Not proven: that the rule holds for a slot of another family (an install method, a Machinefile key, a page panel).
