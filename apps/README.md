# apps

The one program: the core, the primitives it lists and its list of extensions, behind three faces.

| Face                          | Entry                                      | Responsibility                                         |
| ----------------------------- | ------------------------------------------ | ------------------------------------------------------ |
| [Command line](cli/README.md) | [spwn.bin.ts](cli/spwn.bin.ts)             | Translate words into calls and present the answers.    |
| [Desktop](desktop/README.md)  | [Native entry](desktop/native/src/main.rs) | Start the engine and host the window and menu bar.     |
| [Engine](engine/README.md)    | [engine.bin.ts](engine/engine.bin.ts)      | Compose the program and answer calls while it is open. |

[The program declaration](program.yaml) lists its faces. `make build`
targets macOS on arm64. The desktop [manages its engine](desktop/native/README.md)
as a child and tries to stop it on quit. Closing a window can leave the app running.
Check `spwn status` before assuming the engine has stopped.

## Owns

- The [extension list](engine/extensions.ts) and the [assembly](engine/program.ts)
  of the program from the core, primitives and store.
- The [build channel](../packages/core/kernel/program/channels.ts) selected for each app.
  See [Install](../README.md#install) for the corresponding names.

## Never

- Selects a particular extension outside the program's list. The window uses
  [generated contributions](desktop/src/composition/contributions.generated.ts).
- Moves the meaning of a machine operation into one face.
- Treats a command name as a separate implementation of the underlying call.

[Architecture](../docs/concepts/architecture.md) follows a request through these faces.
Use a unit's specs for its rules. Use the [whole-program specs](engine/specs/whole/)
for interactions between units. The [home checks](engine/specs/whole/home/home.test.ts)
keep runs under the common runners and away from the real home. The
[journey](engine/specs/whole/story/story.test.ts) checks answers across the
fleet, pages and menu bar. The [document check](engine/specs/whole/documents/documents.test.ts)
covers demo answers. After changing the extension list, verify the build and
compare the affected channels separately. Removing an extension can leave state behind.
