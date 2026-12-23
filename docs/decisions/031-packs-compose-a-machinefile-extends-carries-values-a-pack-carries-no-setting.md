# ADR-031: Packs compose a Machinefile; extends carries values; a pack carries no setting

**Status:** Proposed
**Date:** 2026-12-06

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The owner's machines are described by roles (a permanent host, a Linux bench, a macOS build machine) that share most of their plugins. The old kits merged lists through `extends`, which the chain of files refuses: a key comes whole from one file, and two unrelated parents must give it alike (`core/machine/machinefile/README.md`). One flat file per role was refused by the owner (`rework/DECISIONS.md`). The Library already has the kind `pack` and the folder `packs/`, and a plugin "names plugins, and says nothing of their contents" (`core/plugin/README.md`). The judgment of the MACHINEFILES plan (`design/MACHINEFILES-JUDGEMENT.md`, plan amendment 187) chose packs, flat, carrying plugins alone.

## Decision

- A Machinefile composes plugins through the key `packs`, a list of Library names of packs, beside the key `plugins`. Both keys are the plugin brick's, `core/machine/plugin`.
- A pack is a flat list of plugin names: `kind: pack`, `summary`, `plugins`. It names no pack and no setting; a pack that does is refused whole (`plugins.unfit`), and a pack no source holds is `plugins.no-pack`.
- The two keys are planned as one union, in order: `plugins` first, then the plugins of the packs the key `plugins` does not install. A plugin either key still wants is never taken back by the other.
- The record of what was applied keeps, for `packs`, every plugin its packs hold, not the pack names, and every plugin it kept before that no apply took back yet: a plugin a pack drops stays there through an apply that takes nothing back, and is taken back by `apply --remove` through that record, unless `plugins:` or another pack still names it. A seam of the core kept off the API gives that record its place (`core/extension/filed.ts`, plan amendment 188, so the API stays 38): a key that prepares its own plan may answer the document its record keeps (`recording`), read back by what it keeps (`keeps`), and its context holds every document of the file and its record (`documentsOf`, `recordOf`), so two keys of one brick plan one union.
- The key `plugins` keeps its record the same way: a plugin whose line left the file stays in it until an apply asked to take back takes it. Until then a plan says in one line that it stays installed, with the command that shows its removal; the night says nothing of it.
- A role's file uses `extends` for values alone, one level, to a base file of `settings`: no list is shared through it. The chain rule is unchanged; this is how the files are written, not a new refusal.

## Consequences

- A role is an image, a list of packs, its own plugins and its values; a shared piece is a pack, and a shared value is the base file.
- Two packs can never give one setting differently, since no pack gives one: the value is the role's, and the chain rule stays as it is.
- A pack that changes moves every machine that follows a file naming it at its next plan: a plugin added is installed, one dropped is taken back on `--remove`.
- An image build bakes the key `plugins` alone; a pack is not baked yet. A pack whose plugins were all installed already, so that its key plans no step, leaves its record as it was until a step of it runs.
