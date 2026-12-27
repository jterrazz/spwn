# ADR-014: The menu bar is a Swift panel inside the app's process, proved by its stories

**Status:** Proposed
**Date:** 2026-11-30

## Context

Spwn is one program: its menu bar lives inside the app, and no background process runs beside it. The desktop app is a Tauri process whose window is a web page. The menu bar of macOS wants a status item and a panel of glass under it, which a web page cannot draw.

The panel must show what needs you without judging it: the engine already ranks, tones and decides which need may be fixed from where.

## Decision

The panel is a static Swift library, `apps/desktop/native/macos/menubar/`, built by `build.rs` on macOS and linked into the app. It is started from the app's setup on its main thread, in the same application as the window. Closing the window hides it, and the process lives until Quit.

It asks the engine through the process alone, by five calls: `engine.status`, `needs.list`, `needs.fix`, `needs.clear` and `overview.read`. `src/menubar.rs` refuses every other call. The panel draws the engine's words and order. It ranks, tones and judges nothing.

Its suite is its stories: each holds the lines the engine answered, beside every word the panel draws of them. They run as `swift run menubar-stories`, an executable rather than a test target, because the Command Line Tools ship no test module. A development build draws one story with `--menubar <story>`.

## Consequences

- The menu bar needs no second process and no install of its own.
- Linking Swift adds its runtime and the AppKit and SwiftUI frameworks to the process. A Linux build compiles none of it.
- The stories prove the drawing as words, not as pixels: the glass, the placement and the item are proved by a capture of a build.
- A Mac running Spwn and Spwn Next shows two items.
