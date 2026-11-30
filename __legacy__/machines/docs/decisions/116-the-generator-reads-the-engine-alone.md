# ADR-116: The generator reads the engine alone

**Status:** Proposed
**Date:** 2026-11-29

## Context

`make generate` (`apps/engine/cmd/generate`) writes the wire's contract, `packages/api`, from the engine's Go. One of its inputs was not the engine's: to pin the views a window asks in its one `engine.state` request ([ADR-101](101-a-change-an-older-peer-cannot-ignore-raises-the-state-revision.md)), it opened the window's source, `apps/desktop/src/domain/views.ts`, and read `VIEW_KEYS` out of it with a regular expression.

That is a border crossed upward. The generator is machinery every app stands on, and it could not be built, moved or run without one app's source tree beside it; a rename in that file, or a list written another way, stopped the compiler of the whole contract.

The read protected one fact: which views a window asks. The engine refuses the whole request for one view it does not know, so a view added to the request is a change an older engine cannot ignore, while a view the engine keeps and no window asks yet (`approvals.list`) is not. Only the request's list tells the two apart, and the window held it.

## Decision

- **The engine declares the views a window asks.** `engine.StateViews` (`apps/engine/engine/state.go`) is the list, beside the revision it belongs to; a view the engine keeps and no window asks yet stays out of it, and a test of `engine/feeds` holds every name on it to a view the engine knows.
- **The window reads the list generated.** `make generate` writes it as `packages/api/views.json`, typed by `views.d.ts`, and the window's `VIEW_KEYS` is that file: it names no view of its own. The `views` pin of `revision.json` is computed from the same list, so it moves exactly when the request does.
- **The generator names no path of the tree but the engine's own, what it writes, and the one world it reads.** The architecture suite holds it (`generator-reads-engine-only`, `specs/architecture/generator_test.go`): the paths it writes outside `apps/engine` and the one it reads are two closed lists, and no path under `apps/` is ever on the second. A fact an app's source holds reaches the generator as an engine declaration the app reads back generated.

## Consequences

- Adding a view to a window is an engine change first: the name joins `engine.StateViews`, the pin moves, and the revision is raised on both sides or the record rebuilt, as [the rule](../reference/api.md#what-raises-the-revision) says. A window cannot ask a view its tree's engine does not pin.
- The rule reads the generator's own source, not its tests. Three tests under `apps/engine` still hold an app's file equal to the engine by opening it: `cmd/generate/bundle_test.go` and `catalog/launch_test.go` (the window's `tauri.conf.json`, the menu bar's `Info.plist`) and `page/revision_test.go` (the menu bar's `Page.swift`). They are not cut here.
- The window's `STATE_REVISION` is still its own constant, held equal to the engine's by `fit.test.ts`, which reads the engine's source: a read downward, which this rule does not forbid.
