# core/extension

The one API everything that extends the core is written against, the core's own bricks included.

| To describe                  | Start with                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------ |
| The value a part contributes | [Extension](extension.ts) and [its public exports](index.ts)                                     |
| The machine it runs on       | [Machine](machine.ts) and [adapters](adapter.ts)                                                 |
| What a face draws            | [Display exports](display.ts), [pages](page.ts) and [navigation](navigation.ts)                  |
| A file contribution          | [Key](key.ts)                                                                                    |
| The published names          | [Extension API](../../docs/reference/extension-api.md) and [the generated declarations](api.txt) |

## Owns

- `defineExtension` accepts one value. A field left out contributes nothing.
  The name and summary identify the part.
- Declarations of calls, commands, pages, checks, jobs and histories.
- Requests for access through grants, named home folders and admin plans.

## Never

- Instantiates the engine or selects which parts ship.
- Gives an extension direct access to an engine brick.
  [The host](../engine/host/host.ts) supplies operations through the declared boundary.

## Which switch wins?

The [engine](../engine/engine/internal/application/switches.ts) reads the machine's
followed Machinefile first, then its saved choice, then the default. A file entry
must be changed in that file. A switch alone leaves files and history in place.

An extension marked `opt` defaults to off. Its [calls can still reach it](../engine/engine/internal/application/here.ts)
so that it can turn itself on. Other extensions default to on. The call check also
lets a request through if reading the switch fails. Keep access checks separate.

## What should a new field prove?

Read [the border specs](specs/border/) and check that an extension can be composed
without opening a real machine. Add both an allowed use and a refusal where access
is restricted. Run `make generate` and review the public surface with its
[usage](../../docs/reference/api-coverage.md).
