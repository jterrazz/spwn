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

[The native entry](src/main.rs) manages the child. An unexpected exit can lead to
a restart. The watcher distinguishes repeated short runs from a child that stayed up.
It keeps the refusal available to the window. A requested quit must end the child
without starting another.

## What can a window send?

The native check uses the [generated actions](src/acts.generated.rs) and the
allowed input forms. Read it with the [desktop adapter](../src/infrastructure/outbound/engine/fleet/exposed.ts).
A form accepted here still needs to pass the engine's checks.

## Where does the bundle come from?

[The build script](../specs/bench/build-app.sh) takes the channel and prepares the
programs and frontend for the app. [The test guide](../../../docs/guides/test.md)
separates the native VM tests from the browser stories.
[Release](../../../docs/guides/release.md) owns the signing and archive steps.
