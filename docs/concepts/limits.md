# What Spwn cannot do yet

Know these before you count on a machine for real work.

| You might expect                   | Today                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| Three macOS machines at once       | Two at most. macOS sets this limit, and counts the machines of other programs too |
| Rebuilding a machine in place      | Make a new one from the same file                                                 |
| Managing another Mac from this one | Not open. Spwn can only check that both builds are compatible                     |
| Starting a machine from another    | Not yet. In a machine, `spwn` shows your machines and changes none                |
| Updating Spwn from the app         | [Update it by hand](../guides/update.md)                                          |

## When a machine is slow to start

A macOS machine can take a few minutes on a busy Mac, or after a power cut. Let it finish.

## When its disk is full

The machine starts, but without its last protections, and Spwn says so. Free some room inside it, stop it, then
start it again.

## When a program is still writing a file

Do not copy that file yet. Spwn refuses a file it sees change, but it cannot see every change.

## When a machine stays on for weeks

Its console log keeps growing while it is on. `spwn machines logs` shows it.

## Next

- [What Spwn trusts](trust.md) says what protects your Mac, and what does not.
- [Update Spwn](../guides/update.md) when a new version lifts one of these.
