# dock

The apps of the Dock of a Mac, left to right, and its gaps, written whole as `com.apple.dock persistent-apps`, and whether it hides itself, `com.apple.dock autohide`, then the Dock restarted.

- The value is `apps:`, `autohide:` or both, as a Machinefile's chain merges them by name (`layer-host` gives `autohide: true`, a machine its apps). A part the value does not name is given back where Spwn set it, as the undo gives it back.
- `apps:` is a list: an app by its name, as its bundle is named in `/Applications`, `/System/Applications`, `/System/Applications/Utilities` or `~/Applications`; a gap as `{ spacer: full }` or `{ spacer: small }`, a map of its own that no app's name can be taken for.
- Writes nothing until every app is found; the first write keeps the Dock as it was in `~/.config/dock-spwn/`, every write the sha256 of the Dock's shape as Spwn wrote it (each item's kind and app), and the undo gives the Dock back, every other default of the Dock kept, only while that shape is unchanged: a Dock he changed since is his, and left.
- The restart of the Dock is its own step of the plan, the one restart a default of a plugin also takes, and the night runs none.
- `autohide:` is yes or no. The first write keeps what the key held, every write what Spwn gave it, and the undo gives it back only while it still holds Spwn's value; a kind other than yes or no is his, and stops the step with nothing written.
- On a Mac alone: a machine with no `defaults` stops the step with nothing written. It may set This Mac (`thisMac`): it writes the Dock's own defaults and its kept files under `~/.config/dock-spwn/`, never a file of his configuration.

## When can the Dock change?

Spwn reads a snapshot and writes each managed key separately. Dropping
a previously managed key requests its undo. Other preferences stay live.
The recovery directory is `~/.config/dock-spwn/`.

| State or event                                                       | Result                                                                                                                 |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Missing or unreadable apps array, unreadable tile or invalid boolean | Refuse before changing a managed key. An empty array and an absent boolean are valid.                                  |
| First write or replacement                                           | Save the original once and stage the new checksums. Keep the previous recovery copy until the change succeeds.         |
| Unmanaged edit during write or undo                                  | Leave that key alone.                                                                                                  |
| Managed edit during preparation                                      | Refuse before replacing it. Keep prior recovery files.                                                                 |
| Publication fails or a write fails without changing its key          | Restore the previous recovery state. A retry of a first write starts from the live values.                             |
| Second key conflicts or fails unchanged                              | Restore the first only if it still matches the value just written.                                                     |
| Interrupted operation, uncertain write or failed rollback            | Leave a pending directory. Refuse both write and undo. Never use pending data as a baseline or permission to clean up. |
| Undo with matching values                                            | Restore the original array and boolean, deleting an originally absent boolean.                                         |
| Undo after an earlier user edit                                      | Leave the edited key as found and release its confirmed record.                                                        |
| Missing partner or damaged recovery data                             | Refuse and keep the evidence.                                                                                          |

The first line of `persistent-apps.sum` identifies the written shape
by tile type and app name. The second checks the saved XML.
Without it, a write and an undo both refuse. Keep both files together. If a transaction
is pending, preserve the directory and compare the saved values with
the live Dock before manual recovery. A preferences write offers no
atomic comparison with an outside editor. Avoid editing the Dock while
applying or undoing a change.
