# app

The one program: the core, the primitives it lists and its list of extensions, behind three faces.

| Face                          | Entry                                      | Responsibility                                         |
| ----------------------------- | ------------------------------------------ | ------------------------------------------------------ |
| [Command line](cli/README.md) | [spwn.bin.ts](cli/spwn.bin.ts)             | Translate words into calls and present the answers.    |
| [Desktop](desktop/README.md)  | [Native entry](desktop/native/src/main.rs) | Start the engine and host the window and menu bar.     |
| [Engine](engine/README.md)    | [engine.bin.ts](engine/engine.bin.ts)      | Compose the program and answer calls while it is open. |

## Owns

- The [extension list](engine/extensions.ts) and the [assembly](engine/program.ts)
  of the program from the core, primitives and store.
- The [build channel](../core/kernel/configuration/channels.ts) selected for each app.
  See [Install](../README.md#install) for the corresponding names.

## Never

- Moves the meaning of a machine operation into one face.
- Treats a command name as a separate implementation of the underlying call.

[Architecture](../docs/concepts/architecture.md) follows a request through these faces.
[Whole-program specs](engine/specs/whole/) exercise the assembled result.
