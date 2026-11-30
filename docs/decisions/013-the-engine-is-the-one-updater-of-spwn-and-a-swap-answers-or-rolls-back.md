# ADR-013: The engine is the one updater of Spwn, and a swap answers or rolls back

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The command line owes `upgrade` and `uninstall`, and a person needs a way to get the program in the first place. The program it replaces had three updaters: the command line checked for a newer version in the background and kept a cache, the engine asked the release page, and the desktop app updated itself. They raced, each ask of the release page was its own, and an update that did not start left a broken install. Until the swap the program must also live beside the released Spwn without touching its commands, `station` and `tart` in `~/.local/bin`.

## Decision

- The engine is the one updater. `engine.upgrade` asks the page of releases for the newest version of a line, stable or beta, through a `Releases` port whose adapter reads GitHub with `curl` through the system door, over HTTPS alone. Nothing asks in the background and nothing is cached. A build of the sources, version `dev`, asks nothing, and the key `upgrade.ask` turns every ask off. Only one ask runs at a time, and an ask cut short by its context is said as cut (`engine.ask-cut`), never as a page that did not answer.
- An upgrade holds the archive to the sum the page names, unpacks it beside the app, and swaps the two in one exchange. The system door gains that act, `Exchange`, a rename that trades two names of one folder, so at every moment either name holds the old app or the new one. The new program must then answer `--version` in its place with the version it was fetched as. If it does not, the two are exchanged back and the call says `engine.rolled-back`; an exchange back that fails says `engine.rollback-failed`, with the name the old app lies under, and never that it rolled back. If it does, the engine ends and the new program starts on trial, as a child of the engine's own process, which Spwn Next still holds. The old app stays beside it until the new engine answers its first hello, `engine.status` on its socket with its own pid; then it is discarded, and the process lives as long as its child. A new engine that ends, or gives no hello within a minute, is ended, the two apps are exchanged back, and the old program starts again in the same process, as ADR-009 allows. While a second app lies beside the app, from a trial or from a swap that did not finish, an upgrade is refused before anything is fetched (`engine.unfinished`).
- The program finds the app it is installed in from the file it runs, following links, as `<folder>/<name>.app/Contents/Resources/bin/spwn-next`. A program run from anywhere else is installed nowhere, and `upgrade` refuses to replace it (`engine.not-installed`).
- `engine.uninstall` is a call answered with Spwn closed, and it refuses while an engine answers. It takes away the link to the program in `~/.local/bin`, but only when that link points into the app, then the folder of the program's state, then the app. The system door gains `Unlink`, which removes a link only when it holds the target it is told, and `Discard`, which removes a folder without following a link. It leaves the folder of the data, which holds the disks of the machines, and says where that folder is. A file another program put at the link's name is kept, and said.
- A person gets the program from `scripts/install/install.sh`. The script runs without sudo and writes only into their home: the app goes in `~/Applications`, held to the release's sums before anything of it runs, and one link `~/.local/bin/spwn-next` points to the program inside it. A name already taken at either place refuses the run before anything is fetched.

## Consequences

- The desktop window is a process of the app swapped away: the engine comes back as the new build, but the window stays the old one until Spwn Next is opened again.
- A sum proves that the bytes are the release's, not who built them, as ADR-004 says. Whether macOS keeps a signed app's grants, such as the Local Network one, across a swap is proved on a real signed release, never on these fakes.
- No release of Spwn Next exists yet, so the GitHub adapter is unproved against the real page.
- Today's launch jobs and the released Spwn's links and bundle parts are not this program's to remove. They go to the swap script, not to `uninstall`.
