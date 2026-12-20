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

## What can run at the same time?

The [socket](serve.ts) admits a local peer only when its user matches the
engine's. That includes other programs running as this user.
[Buffered writes](../../core/engine/system/internal/infrastructure/local/listened.ts)
are limited to 8 MiB **per connection**. A slow reader can lose its connection.
This limit does not bound the combined memory of every reader.

Reads and watches can run beside changes. Changes can wait for shared or
exclusive [locks](locks.ts). The default [60-second wait](bounded.ts) for
a turn can end in `engine.busy`. It is not a deadline for the work itself.

## Which actions reach the journal?

With a journal attached, [dispatch](guarded.ts) records calls that ask for
confirmation, plus `images.build`, `images.update`, `machines.create`,
`needs.fix` and `upkeep.set`. Planning bypasses this recording. Ordinary
reads are outside it. Rules [record their own runs](../../core/engine/rules/internal/application/actions.ts).

The measured duration excludes time waiting for the turn. [Recording](ended.ts)
runs after the turn is released. The engine normally waits up to five seconds
for it. A failure or timeout leaves the action's result unchanged. Check the
machine before repeating work missing from the [journal](../../primitives/journal/README.md).
