# ADR-014: The menu bar is a Swift panel inside the app's process, proved by its stories

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

Spwn is one program: like Docker Desktop, its menu bar lives inside the app, and no background process runs beside it (the owner's ruling of 2026-11-25). The desktop app is a Tauri process whose window is a web page. The menu bar of macOS wants a status item and a panel of glass under it, which the web page cannot draw. The legacy tree drew it as an NSPanel holding an NSGlassEffectView, whose suite was its stories (its ADR-021, ADR-026, ADR-036, ADR-069 and ADR-096).

The panel must show what needs the owner without judging it: the engine already ranks, tones and decides which need may be fixed from where.

## Decision

The panel is a static Swift library, `app/desktop/native/macos/menubar/`, built by `build.rs` on macOS and linked into Spwn Next. It is started from the app's setup on its main thread, in the same application as the window. Closing the window hides it, and the process lives until Quit.

It asks the engine through the process alone, by five calls: `engine.status`, `needs.list`, `needs.fix`, `needs.clear` and `overview.read`. `src/menubar.rs` refuses every other call. Each call is one line to the engine's socket, answered off the main thread. The panel draws the engine's words and order; it ranks, tones and judges nothing.

Its suite is its stories: each story holds the lines the engine answered, beside every word the panel draws of them. The stories run as `swift run menubar-stories`, an executable rather than a test target, because the Command Line Tools ship no test module. A build of development draws one story with `--menubar <story>`.

## Consequences

- The menu bar needs no second process and no install of its own; it shares the window's lifetime and its updates.
- Linking Swift adds the Swift runtime of `/usr/lib/swift` and the AppKit and SwiftUI frameworks to the process; a Linux build compiles none of it.
- The stories prove the drawing as words, not as pixels: the glass, the placement and the item are proved by a capture of a build, not by the suite.
- Until today's Spwn is swapped for Spwn Next, a Mac running both shows two items.
- The socket and the line of the wire are read here and in the window's own client of the new engine (`next.rs`, lot S3-14a): whichever merges second folds them into one.
