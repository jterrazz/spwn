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

## What keeps the engine running?

Closing the Mac window hides it. The menu bar and engine can keep running.
On Quit, the app [checks for active operations](src/next.rs). If it names work,
**Wait** defers quitting until the work ends. **Cancel and quit** asks the engine
to interrupt it. If both attempts to learn what is running time out, the app asks
before quitting.

[The native entry](src/main.rs) starts the bundled engine. After unexpected exits
the [watcher](src/engine_child.rs) retries after 1, 2, 4, 8 and 16 seconds. A run
of at least a minute resets that sequence. A changed or missing program, a failed
start or a requested quit stops the watcher.

## When can I set the memory aside?

Only `memory.other-shape` and `memory.unmigrated` offer this recovery. On
confirmation the app tries to take the lock and [set aside](src/refusal.rs)
`memory.db` and any SQLite log and shared memory files in the same folder.
It refuses a held lock, a symlink or an existing backup name. A successful move
does not guarantee a restart. Keep the backup path if the next start fails.

## What can a window send?

The native check uses the [generated actions](src/acts.generated.rs) and the
allowed input forms. Read it with the [desktop adapter](../src/infrastructure/outbound/engine/fleet/exposed.ts).
A form accepted here still needs to pass the engine's checks.

[Run a command](src/machines.rs) passes up to 256 words to the bundled CLI
without a local shell. It allows two minutes and keeps up to 1 MiB each of standard
output and error. **Open terminal** starts an interactive session instead.

The [Local Network probe](src/reach.rs) sends a datagram and can trigger a system
prompt. A first `not-yet` can mean the prompt is pending. A later
`refused-or-unreachable` does not distinguish a denial from a network failure.

## Where does the bundle come from?

[The build script](../specs/bench/build-app.sh) takes the channel and prepares the
programs and frontend for the app. [The test guide](../../../docs/guides/test.md)
separates the native VM tests from the browser stories.
[Release](../../../docs/guides/release.md) owns the signing and archive steps.
