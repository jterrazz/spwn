# dock

The apps of the Dock of a Mac, left to right, and its gaps, written whole as `com.apple.dock persistent-apps`, and whether it hides itself, `com.apple.dock autohide`, then the Dock restarted.

- The value is `apps:`, `autohide:` or both, as a Machinefile's chain merges them by name (`layer-host` gives `autohide: true`, a machine its apps). A part the value does not name is given back where Spwn set it, as the undo gives it back.
- `apps:` is a list: an app by its name, as its bundle is named in `/Applications`, `/System/Applications`, `/System/Applications/Utilities` or `~/Applications`; a gap as `{ spacer: full }` or `{ spacer: small }`, a map of its own that no app's name can be taken for.
- Writes nothing until every app is found; the first write keeps the Dock as it was in `~/.config/dock-spwn/`, every write the sha256 of the Dock's shape as Spwn wrote it (each item's kind and app), and the undo gives the Dock back, every other default of the Dock kept, only while that shape is unchanged: a Dock he changed since is his, and left.
- The restart of the Dock is its own step of the plan, the one restart a default of a plugin also takes, and the night runs none.
- `autohide:` is yes or no. The first write keeps what the key held, every write what Spwn gave it, and the undo gives it back only while it still holds Spwn's value; a kind other than yes or no is his, and stops the step with nothing written.
- On a Mac alone: a machine with no `defaults` stops the step with nothing written. It may set This Mac (`thisMac`): it writes the Dock's own defaults and its kept files under `~/.config/dock-spwn/`, never a file of his configuration.
