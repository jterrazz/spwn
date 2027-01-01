# Native desktop

The native process hosts the Mac window and menu bar and manages the engine that belongs to the app.

| Task                            | Implementation                   | Proof                                   |
| ------------------------------- | -------------------------------- | --------------------------------------- |
| Start, watch or stop the engine | [Child](src/engine_child.rs)     | [Child tests](src/engine_child_test.rs) |
| Talk to the engine              | [Engine connection](src/link.rs) | [Link tests](src/link_test.rs)          |
| Check a request from the page   | [Native commands](src/next.rs)   | [Command tests](src/next_test.rs)       |
| Show the window                 | [Window](src/window.rs)          | [Window tests](src/window_test.rs)      |
| Open at login                   | [Login](src/login.rs)            | [Login tests](src/login_test.rs)        |
| Update the menu bar             | [Bridge](src/menubar.rs)         | [Swift stories](macos/menubar/stories/) |
| Deliver a notice                | [Notices](src/notices.rs)        | [Notice tests](src/notices_test.rs)     |
| Keep the owner's choices        | [Choices](src/chosen.rs)         | [Choice tests](src/chosen_test.rs)      |

## What keeps the engine running?

Closing the Mac window hides it and removes the app from the Dock until shown
again. The menu bar and engine can keep running. A normal launch shows the
window when ready or after a 1.5 second fallback. A launch at login stays
in the menu bar until you open the window. With its icon hidden in Settings the
app stays in the Dock instead, in both cases.

On Quit, the app [checks for active operations](src/next.rs). If it names work,
**Wait** defers quitting until the work ends. **Cancel and quit** asks the engine
to interrupt it. If both attempts to learn what is running time out, the app asks
before quitting. Dismiss the question to leave the app running.
The normal quit request does not ask to stop machines. Check them separately.
An interruption request does not undo work already performed.

[The native entry](src/main.rs) starts `Contents/Resources/bin/spwn-engine`
with `internal engine`. It never searches `PATH` for a missing program.
The child starts at `/` with only `HOME` and `LANG` when present and a fixed
`PATH` of `/usr/bin:/bin:/usr/sbin:/sbin`. It is also told to collect its
memory [twice a minute](src/engine_child.rs), so that it does not wake the
computer at rest. The folder where you opened the app does not supply the
engine's project configuration.

The app holds the write end of the engine's stdin pipe. Losing it signals
shutdown. On exit the app tries `SIGTERM`, then a kill after five seconds
if the child is still running. After unexpected exits
the [watcher](src/engine_child.rs) retries after 1, 2, 4, 8 and 16 seconds. A run
of at least a minute resets that sequence. A changed or missing program, a failed
start or a requested quit stops the watcher.

## How do I check a sleeping window?

AppKit reports visibility, minimization, occlusion and screen lock. The
[native connection registry](src/calls.rs) releases fleet and operation
watches immediately, including a watch still connecting. An action can
finish while hidden. The child watcher checks once a second in this state.
Notices remain connected. The [webview](../src/infrastructure/outbound/shell/visibility.ts)
checks the current report number before resuming so queued reveals cannot
restart old subscriptions.

In a disposable Mac guest, launch the bundle executable with
`SPWN_IDLE_PROBE=1` and filter standard error for lines starting with
`spwn-idle `. Match the `native` and `web` report numbers (`serial`).
The latter reports the document's visibility, active state, animation
counts, canvas count, pending engine timers and cumulative timer firings.
A covered window should show `active=0` even if the document reports
`hidden=0`. Watch starts and ends, blocked polls, menu requests and notice
reconnections have separate entries. The probe adds no periodic work
and records no request payloads.

## When can I set the memory aside?

After a failed start the app retains the child pid and up to four lines of
stderr, each limited to 512 bytes. A refusal in `engine.lock` normally has to
match that pid. An unlocked record matching the same refusal text can also
qualify. The decision uses the code. The window receives the words and
whether recovery is available.

Only `memory.other-shape` and `memory.unmigrated` offer this recovery. On
confirmation the app tries to take the lock and [set aside](src/refusal.rs)
`memory.db` and any SQLite log and shared memory files in the same folder.
It refuses a held lock, a symlink, another user's file or an existing backup
name. It creates hard links under `memory.db.<shape>.<UTC time>.bak` and
matching names for the other files before unlinking the originals. Cleanup
can fail partway. Check both sets of names on error and protect the backups
as you would the original data. A successful move does not guarantee a restart. A new empty database does not restore any previous settings or history.

## What can a window send?

The native check uses the [generated actions](src/acts.generated.rs) and the
allowed input forms. Read it with the [desktop adapter](../src/infrastructure/outbound/engine/fleet/exposed.ts).
The [window bridge](src/next.rs) requires an object for input. Its lists cover
reads, machine controls, setup, image updates, operations, permission reports
and selected fleet changes. Of the generated page actions only `accounts.sign-in`,
`machinefile.apply`, `machines.create` and `needs.fix` can pass through that
list. It also checks approval forms. Reads and permission reports take none.
Enabling either automatic deletion rule requires a local yes with no target
or typed word. Deletion of a machine and forgetting a device require a
matching name. A removal preview may omit consent. Executing the removal
requires a digest and the machine name.

A page cannot name a folder to open. `sources.open` is in none of these lists.
[Open folder](src/folders.rs) takes no input. The app shows the macOS folder
panel, sends the engine the path chosen there and tells the page only the
outcome. A second press while the panel is up does nothing. `sources.remove` closes a folder and requires a yes.

The Native job of the [Check workflow](../../../.github/workflows/check.yaml) runs
the tests of these lists on every pull request. Run them with `make native-test`.

A form accepted here still needs to pass the engine's checks. Each window
request uses its own connection. A line over 4 MiB can lose the answer.
A lost reply does not mean that an action had no effect.

## Can I reach a terminal from the window?

[Open terminal](../src/infrastructure/inbound/window/overlays/terminal.tsx) opens
This Mac or a running local guest. The [native adapter](src/machines.rs) runs it
outside the window's engine socket. For a guest it uses
the bundled CLI, `Contents/Resources/bin/spwn`. A guest name must have 1–63 lowercase ASCII
letters, digits or dashes and cannot begin with a dash.

- The terminal adapter asks `/usr/bin/open` for Terminal. For This Mac it opens
  the app's home. For a guest it writes a `<machine>.command` opener for
  `spwn machines ssh` and a file with the program path and home in the app's
  `spwn-terminal` or `spwn-next-terminal` temporary folder. It creates that directory with mode
  `0700` and refuses a symlink, another user's directory
  or a directory with any group or other permissions. These files
  can outlive the session.
- The sign-in adapter takes a machine and the key of a service, never a
  command. It asks the engine who is signed in, then opens Terminal on a
  `<machine>.<service>.command` file that runs `spwn accounts sign-in` with `--on`.
  An unknown name, a stopped machine, a missing tool or an existing sign-in
  opens nothing and returns the reason. Success means Terminal opened. Read the
  check again to know whether the sign-in worked.
- The command adapter runs one command, the sample of a job, after
  `spwn machines exec <machine> --`, with the engine's environment, no local shell
  and no stdin. Any other command is refused before anything runs. It tries to end the local process
  group after two minutes. It keeps at most 1 MiB **per stream**. Output can
  be truncated, and a local timeout does not establish that remote work stopped.

## When does macOS ask for access?

Only an explicit **Open at login** change asks to register or unregister the
[app's login item](macos/menubar/sources/panel/Login.swift). Registration may
need approval in System Settings. Check the returned state. In debug builds
and off macOS the [switch](src/login.rs) is unavailable. The Guide can
offer it again if you leave it off.

The [Local Network probe](src/reach.rs) waits for the first press before
sending anything. It sends a one-byte UDP datagram to `224.0.0.251:9`
with one hop. It can try up to 20 times, one second apart. A send can
trigger a system prompt. Once macOS held an ask, in this launch or an earlier
one after its prompt had its time (`held`), the next tries three times: no prompt is left to wait for. An ask
that found no network, or a prompt left up when Spwn quit, shortens nothing. Later permission reads can repeat the probe. A first `not-yet` can mean the prompt is pending. A later
`refused-or-unreachable` does not distinguish a denial from a network failure.
After denial, change the setting in System Settings: macOS has no address for the
list of Local Network, so the button opens Privacy & Security. macOS gives no way
to read the grant without asking, so a new launch says what the last ask found
and when, and only the version that was let through asks again by itself. An allowed send
does not prove a specific machine is reachable.

[Notifications](macos/menubar/sources/panel/Notices.swift) require authorization
or provisional delivery. The permission prompt comes from the owner's
**Allow** action, in the Guide or in Settings. A click on a notice brings the window
back on what it speaks of: the journal for an act, its machine for a need. While the app runs, [the watch](src/notices.rs) forwards
recognized notices about a long action ending or a new need. It needs a
nonempty title. Each kind can be turned off in Settings: it then posts nothing,
and the menu bar still refreshes. While no engine answers it looks every 250 ms for fifteen
seconds, then every five seconds. A watch that ends within five seconds is
asked again after five. An overlong line (64 KiB limit) ends the watch. Expect no delivery from this watch
while the app is closed.

## What does the menu bar know?

The macOS [panel](macos/menubar/sources/panel/Host.swift) runs in the app.
Its [bridge](src/menubar.rs) allows `engine.status`, `needs.list`, `overview.read`,
`needs.fix` and `needs.clear` only. The last two identify a need by id.
The panel keeps the engine's ordering and tones and offers a fix only for
a need read on this Mac that carries one. It never displays the underlying call.
An unreadable reply is foreign and cannot establish that the engine stopped.

The panel refreshes on launch, on opening, after actions, on incoming engine
notices and when the notice connection opens or ends. A normal launch can
show the slashed mark until the starting engine accepts that connection.
The engine reads the needs again after any act from any client and says when
one left. A need that changes with no act, such as a disk freed in Finder,
can leave the mark out of date for up to five minutes.
[Overlapping reads](macos/menubar/sources/panel/Flights.swift) of one kind
share the outstanding request. The last answer can remain visible with its
age. An action during a read schedules another read when that one ends.
The bridge gives connection three seconds and sets a two-minute read
timeout. A cut or overlong line (4 MiB limit) can lose the answer.

With more than one Mac each machine stands under its own. The engine counts the
machines of this Mac alone, so another Mac shows only what it reported as a need.

## What can remain after a run?

**Changing `HOME` alone does not isolate a Mac test.** The
[window's storage key](../src/infrastructure/outbound/shell/macos.ts) uses
the reported absolute home when available and a shared fallback otherwise.
WebKit and macOS can still write under the signed-in user's
`~/Library/WebKit/<id>`, `~/Library/Caches/<id>` and
`~/Library/Preferences/<id>.plist` and in the user's temporary folder.
Separate bundle identifiers separate names. They do not isolate accounts.
Use a disposable macOS VM. The [footprint tests](src/footprint_test.rs)
inspect the named sources. They cannot account for everything a dependency,
the webview or an installed app writes.

## Where does the bundle come from?

[The build script](../specs/bench/build-app.sh) takes the channel and prepares the
programs and frontend for the app. [The native build](build.rs) requires a
channel and refuses `dev` on the release channel. Only development launches
read `--menubar <story>`, `--menubar-open` and `--notice <words>`.
The latter uses the normal posting path. Keep story data out of a release.
The native entry does not install updates.

Use `make mac-menubar` for the Swift stories and placement checks on a
disposable macOS VM. The story runner's `--write` option overwrites the expected
drawings. The [test guide](../../../docs/guides/test.md) separates the native VM tests from the browser stories.
[Release](../../../docs/guides/release.md) owns the signing and archive steps.

### Where does the app keep the licenses of others?

[The app bundle](tauri.conf.json) includes `Credits.rtf`, which macOS shows in the About window.
`make licenses` writes it from the lockfiles. Run it when a dependency moves.

### Which icon files travel together?

[The app bundle](tauri.conf.json) includes `icons/Assets.car`.
[Info.plist](Info.plist) names `AppIcon`. To change the [layered source](icons/source/app-icon/),
stage the folder under its Apple bundle name before using Xcode's `actool`.
From this directory, prepare a copy with the exact layer paths Apple expects.

```sh
stage=$(mktemp -d)
mkdir "$stage/AppIcon.icon"
cp icons/source/app-icon/icon.json "$stage/AppIcon.icon/"
cp -R icons/source/app-icon/layers "$stage/AppIcon.icon/Assets"
```

Compile `"$stage/AppIcon.icon"` and record the source sum from inside that copy.
Keep the source files in `icons/source/app-icon/` in sync with it.
A build VM without Xcode needs the compiled catalogue. Keep it with
the recorded source sum. The [icon check](../../../specs/shipped/plist/icon.test.ts)
compares the source with that sum. It cannot establish which bytes
the compiler wrote.

The [asset script](../specs/bench/build-icons.sh) has separate `dock`
and `glyph` paths. They produce the PNGs and `icon.icns` from the
rendered Dock image and the menu bar marks from SVGs. Neither path
rebuilds the catalogue.
