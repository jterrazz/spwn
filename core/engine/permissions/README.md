# permissions

The consents macOS gives Spwn on the Mac it runs on, each read truthfully and asked for.

A permission is a consent the owner gives in System Settings. The brick knows the ones the program asks of its Mac, why, and whether a part of the work stops without each; it says how each stands only from what a read returned, and opens the pane where each is given. It never gives one, and nothing it runs asks macOS a question.

```sh
spwn-next permissions list
spwn-next permissions ask "Local Network"
```

## Read it in five minutes

1. `contract/permissions.ts`: three calls, `permissions.list`, `permissions.ask` and the window's `permissions.tell`, which take no machine, and the three ways asking fails. A row of the list is a row of the Permissions page as it draws it: the name, what it lets Spwn do, whether it is required, its state, and the label of its button.
2. `internal/domain/permission.go`: the closed list of what the program asks of its Mac, the four words a state can be, who can read each permission, and the button that asks it in each state.
3. `internal/application/permissions.go`: a row is what the window told of a permission it reads, and anything else is not read; asking opens a pane.
4. `internal/infrastructure/macos/settings.go`: the one command the brick runs, `/usr/bin/open` of a pane, through the system door.
5. `composition.go`: the two calls, handed the door to this Mac.

## Two lists that never share a word

- **What the program asks of the Mac it runs on**: `Local Network` (required), `Open at login`, `Notifications`, `Touch ID`, each by the name the Permissions page shows, which is the one `permissions ask` takes. They are this brick's, given to Spwn Next, the app the engine runs inside.
- **What a plugin needs in the machine it is installed on**: `accessibility`, `screen-recording`, `full-disk-access`. They are the words of the plugin's manifest, `core/plugin`, granted at install; this brick neither lists nor asks them.

A proof holds that no word is in both, whatever its case and its spaces.

## How a state is read

- A state is one of four words: `granted`, `missing`, `not-asked`, `not-read`. Any other word, the empty one included, is `not-read`, so no path leads from an unknown to `granted`.
- `Local Network` is said by macOS to no process before it asks the owner, so it always reads `not-read`, whatever anyone tells.
- `Open at login`, `Notifications` and `Touch ID` are said by macOS only to the app it charges, Spwn Next's window, which tells the engine after each of its reads by `permissions.tell`, one flag each, the last tell replacing the one before whole. Until it does, and whenever what it told cannot be read, they read `not-read`, each with the reason.
- A row's button is none once `granted`, `Ask` while `not-asked`, and `Open System Settings` otherwise, as the page draws it.
- Listing runs no program of the Mac. Asking runs one, `open`, whatever the button says, and refuses only a permission read `granted`.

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

- The window tells the engine what it read by `permissions.tell` (plan amendment 195 (b)): an uncommanded act, never part of the extension API, which the process lets through with no word, held in the engine's memory alone. Until the window's first read, and after an engine restart until its next one, every row it reads says `not-read`.
- `Ask` on a permission never asked opens its pane like any other, and macOS lists Spwn Next there only once something of Spwn Next has asked it: the question the page's `Ask` stands for is the window's to put. The app puts it for Notifications alone, when the owner presses Allow for them (`app/desktop/native`, "The notifications"); the demo's Allow reaches it; the window over the engine offers no Allow until a part declares the Permissions page (PAGES-DECLARE), and its process refuses this brick's `Ask`.
- Local Network, the one required permission, never reads `missing`: macOS says it to no process before it asks the owner, so nothing reads it, and it reads `not-read` whether it is given or not. So no "needs you" can be raised for it from this list, the Permissions page's notice that it is missing included; what needs the owner on this Mac is the needs brick's to raise, `core/engine/findings`, from what this list read, and never this brick's.
- No pane has been opened on a real Mac yet, and that a permission given there reads `granted` waits for the window's read and a hand that gives it: the case that attests both, with the one that settles whose grants macOS charges, waits in `specs/acceptance/README.md`, "Pending".
- The promise of `internal/domain/permission.go:58` is kept by the engine's watch `engine.notices` (`core/engine/engine`) and the app that posts it (`app/desktop/native`, "The notifications"), but a notice reaches the owner only once he has given Spwn Next its Notifications, which macOS lists only after the app asked: the app asks when he presses Allow for them, which only the demo's window reaches yet.
