# permissions

The consents macOS gives Spwn on the Mac it runs on, each read truthfully and asked for.

A permission is a consent the owner gives in System Settings. The brick knows the ones the program asks of its Mac, why, and whether a part of the work stops without each; it says how each stands only from what a read returned, and opens the pane where each is given. It never gives one, and nothing it runs asks macOS a question.

```sh
spwn-next permissions list
spwn-next permissions ask local-network
```

## Read it in five minutes

1. `contract/permissions.go`: two calls, `permissions.list` and `permissions.ask`, which take no machine, and the three ways asking fails.
2. `internal/domain/permission.go`: the closed list of what the program asks of its Mac, the three words a state can be, and who can read each permission.
3. `internal/application/permissions.go`: a row is what the window told of a permission it reads, and anything else is not read; asking opens a pane.
4. `internal/infrastructure/macos/settings.go`: the one command the brick runs, `/usr/bin/open` of a pane, through the system door.
5. `composition.go`: the two calls, handed the door to this Mac.

## Two lists that never share a word

- **What the program asks of the Mac it runs on**: `local-network` (required), `open-at-login`, `notifications`. They are this brick's, given to Spwn Next, the app the engine runs inside.
- **What a plugin needs in the machine it is installed on**: `accessibility`, `screen-recording`, `full-disk-access`. They are the words of the plugin's manifest, `core/plugin`, granted at install; this brick neither lists nor asks them.

A proof holds that no word is in both.

## How a state is read

- A state is one of three words: `granted`, `missing`, `not-read`. Any other word, the empty one included, is `not-read`, so no path leads from an unknown to `granted`.
- `local-network` is said by macOS to no process before it asks the owner, so it always reads `not-read`, whatever anyone tells.
- `open-at-login` and `notifications` are said by macOS only to the app it charges, Spwn Next's window, which tells the engine. Until it does, and whenever what it told cannot be read, they read `not-read`, each with the reason.
- Listing runs no program of the Mac. Asking runs one, `open`, and refuses only a permission read `granted`.

## Who reads it

- **The Permissions page and the Guide** of the desktop app, `app/desktop`, which draw this list and press `permissions ask`.
- **The hello between two engines**: `permissions` is a guard channel, so engines that differ on it refuse the whole link.

## Owns

- The closed list of what the program asks of its Mac: the name, the reason, whether it is required, its pane.
- How each stands, read from what was told each time and never remembered.
- The pane each is given in, opened at the owner's ask.

## Never

- A consent given in the place of the owner.
- A state it did not read: an unknown is `not-read`, never `granted`.
- A read that asks: no datagram, no prompt, no question to macOS.
- A permission of a plugin, or of a machine.
- A second word: it is a permission in the product, on the command line and in the window.

## What is a seed here

- No window tells the engine anything yet (`macos.Untold`), so every row reads `not-read` until the desktop's Permissions page is plugged.
- A required permission said missing is a need of this Mac; the one required permission has no reader, so no need is raised yet, and what needs the owner on this Mac is the overview's to show.
- No pane has been opened on a real Mac yet, and that a permission given there reads `granted` waits for the window's read and a hand that gives it: the case that attests both, with the one that settles whose grants macOS charges, waits in `specs/acceptance/README.md`, "Pending".
