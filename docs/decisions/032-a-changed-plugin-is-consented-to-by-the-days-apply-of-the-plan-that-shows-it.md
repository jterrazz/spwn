# ADR-032: A changed plugin is consented to by the day's apply of the plan that shows it

**Status:** Proposed
**Date:** 2026-12-10

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

A record of the plugin brick keeps the sum of every byte of the plugin's file and of each file its settings take from the store (`core/machine/plugin/README.md`). Until now a recorded plugin whose sum changed refused the whole plan of a Machinefile's key `plugins`, and only `plugins install --confirm <name>` on each machine named it again, while a machine that never had the plugin installed it on `machinefile apply --seen <digest>` alone. On the owner's fleet that meant retyping each changed plugin's name on each machine after his own `sources update` (`P/toolkit/t0/mf-day-m1-proof.txt`, plan amendment 208), and on 2026-12-08 an agent typed it for him (amendment 213). The judgment `design/FLEET-CONSENT.md` (Fable, 2026-12-07) proposed letting the plan carry the change; the owner answered "2 ok" (DECISIONS of 2026-12-10, FLEET-CONSENT: the day's apply --seen is the consent).

## Decision

- A recorded plugin whose file, or a file it takes from the store, changed since its install is planned again by a Machinefile's key. Each of its steps says "changed since its install" and the plugin's whole sum now, so the plan's digest names those bytes, a byte that changes no other word of a step (a permission, a `requires`) included.
- Its carry runs only on a person's word for that plan, which `machinefile apply --seen <digest> --yes` gives. The night gives none: there it is `plugins.source-changed`, before anything of the key runs, its record kept byte for byte.
- A fetched body that changed while the plugin's file did not, and a changed way, still refuse the whole plan; the refusal names the command that confirms the plugin again, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`.
- `plugins install` and `plugins update` are unchanged: a changed plugin they reach without its name is refused.
- One rule for `@spwn`, `@fleet` and any other source, a copy or a clone: each is pinned by a commit, and the plan shows what will run.

## Consequences

- After `sources update`, each machine's `machinefile plan` shows the changed plugins marked, and its `apply --seen` of that digest is the consent, per machine; a digest read before the update names another plan and runs nothing (`machinefile.plan-changed`).
- A changed plugin never runs at night. Another key of the same file may still run its non-admin steps from the new commit before the key `plugins` refuses; closing that gap needs a public mark on a step that asks a word, which this decision leaves out.
- An installer that moves under an unchanged file (a fetched body) is an author nobody announced, so it keeps the name typed again.
