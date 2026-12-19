# engine

The process of the program: it holds the composed core while the program is open, and answers its other faces.

| To trace                                 | Start with                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------- |
| Which calls this build declares          | [Declarations](declared.ts) and [extensions](extensions.ts)                            |
| What a running engine receives           | [Shipped inputs](shipped.ts), [configuration](composing.ts) and [assembly](program.ts) |
| What it can read from the built-in store | [Stored files](stored.ts) and [the store](../../store/README.md)                       |
| What keeps the process alive             | [Entry](engine.bin.ts), [lifetime](life.ts) and [service](serve.ts)                    |
| What the app can do as a whole           | [Assembly specs](specs/whole/)                                                         |

## Owns

- The choice of real services, program parts and [face declarations](faces.ts).
- The running process, its local connection and the connection to the desktop that starts it.
- The declarations tools can inspect without running a machine.

## Never

- Implements a machine operation inside the process entry.
- Lets the declaration path silently open a service. Its default door refuses access.

## What happens at startup?

The service holds the lock for its place while managing the socket.
It opens the log before memory and records the process id once the socket is bound.
The desktop keeps the child's input open. Closing it ends the service.

See [the core engine](../../core/engine/engine/README.md) for dispatch and scheduled
work, and [trust boundaries](../../docs/concepts/trust.md) for what the build and
local state can establish.
