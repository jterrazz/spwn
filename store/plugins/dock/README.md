# dock

The apps of the Dock of a Mac, left to right, and its gaps, written whole as `com.apple.dock persistent-apps`, then the Dock restarted.

- The value is `apps:`, a list: an app by its name, as its bundle is named in `/Applications`, `/System/Applications`, `/System/Applications/Utilities` or `~/Applications`; a gap as `{ spacer: full }` or `{ spacer: small }`, a map of its own that no app's name can be taken for.
- Writes nothing until every app is found; the first write keeps the Dock as it was in `~/.config/dock-spwn/`, and the undo gives it back, every other default of the Dock kept.
- The restart of the Dock is its own step of the plan, the one restart a default of a plugin also takes, and the night runs none.
- On a Mac alone: a machine with no `defaults` stops the step with nothing written.
