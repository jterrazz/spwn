# ADR-031: Packs compose a Machinefile; extends carries values; a pack carries no setting

**Status:** Proposed
**Date:** 2026-12-06

## Context

Machines are often described by roles (a permanent host, a Linux builder, a macOS builder) that share most of their plugins. The chain of files refuses to merge lists: a key comes whole from one file, and two unrelated parents must give it alike. One flat file per role would repeat every shared plugin.

## Decision

- A Machinefile composes plugins through the key `packs`, a list of Library names of packs, beside the key `plugins`. Both keys are the plugin brick's, `packages/core/machine/plugin`.
- A pack is a flat list of plugin names: `kind: pack`, `summary`, `plugins`. It names no pack and no setting. A pack that does is refused whole (`plugins.unfit`), and a pack no source holds is `plugins.no-pack`.
- The two keys are planned as one union, in order: `plugins` first, then the plugins of the packs that `plugins` does not install. A plugin either key still wants is never taken back by the other.
- The record of what was applied keeps, for `packs`, every plugin its packs hold, not the pack names. A plugin a pack drops, or a line that left `plugins`, stays in the record until `apply --remove` takes it back. Until then a plan says in one line that it stays installed, with the command that shows its removal. The night says nothing of it.
- A role's file uses `extends` for values alone, one level, to a base file of `settings`. This is how files are written, not a refusal.

## Consequences

- A role is an image, a list of packs, its own plugins and its values.
- Two packs can never give one setting differently, since no pack gives one.
- A pack that changes moves every machine that follows a file naming it at its next plan.
- An image build bakes the key `plugins` alone. A pack whose plugins were all installed already plans no step, and leaves its record as it was until a step of it runs.
