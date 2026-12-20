# channel

The contract of one channel between two computers, compared when they meet, so that only a channel that differs is switched off.

In this build, a guard mismatch refuses the whole link.
An ordinary mismatch disables that channel and its dependents.

## Owns

- The [hello](hello.ts), [marks](mark.ts) and [comparison](compare.ts) for a pair of engines.
- The document shapes for the frames they exchange.

## Never

- Opens the connection. The [link between engines](../../engine/link/README.md) carries the frames.
- Decides whether the owner trusts another device.

## What happens when builds differ?

| Difference                                                        | Result                                                   |
| ----------------------------------------------------------------- | -------------------------------------------------------- |
| The program or link format differs                                | Refuse the link.                                         |
| A guard required by either side is absent or has a different mark | Refuse the link.                                         |
| An ordinary channel is absent or differs                          | Leave it off. A channel that needs it cannot run either. |

Both sides contribute dependencies. The [comparison tests](__tests__/compare.test.ts)
show which channels remain available. [Link channels](../../../docs/reference/channels.md)
lists the marks this build declares.
