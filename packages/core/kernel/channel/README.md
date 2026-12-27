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
| The hello format (`spwn`) or link mark (`link`) differs           | Refuse the link.                                         |
| A guard required by either side is absent or has a different mark | Refuse the link.                                         |
| An ordinary channel is absent or differs                          | Leave it off. A channel that needs it cannot run either. |

Both sides contribute dependencies. The [comparison tests](__tests__/compare.test.ts)
show which channels remain available. [Link channels](../../../../docs/reference/channels.md)
lists the marks this build declares. The build label helps identify a peer.
It never selects a translation. The [sentence](sentence.ts) names the older
of the two [versions](release.ts) as the Mac to update, and never a field. A disabled channel refuses calls in both
directions. The [engine](../../engine/engine/internal/application/channels.ts)
names `device`, `grants`, `permissions` and `vault` as guards.
A [diagnostic read](../../engine/link/README.md) can still explain a guard
refusal if the format and link mark agree. The app does not open this
device transport.

## What changes a mark?

[Composition](of.ts) derives a channel from each family of calls, including
an extension's. It records call names, input and answer shapes, wire names,
optional fields, closed lists, failure codes, confirmation and watch flags.
Do not nest separately declared documents of the same name. The reader
could mistake one for a recursive reference and composition refuses it.

A family needs another if it holds a document that only that other family
takes or returns. Shared documents and kernel vocabulary add no dependency.
The [canonical description](mark.ts) includes the channel, its guard flag,
dependencies and calls. Its hash excludes summaries, examples and failure
wording. Never write a mark by hand. Verification rejects a different hash,
a malformed description, the wrong channel name or noncanonical bytes.

## What can end an exchange?

The [hello reader](hello.ts) checks the format first, then reads the whole
document strictly. The link mark covers the challenge, greeting, hello,
frame, answer and description exchange. [Raise the format](page.ts) before
changing those shapes. Never lower it. The comparison against a committed
page needs a recognizable format and mark.

The [proof](proved.ts) binds the format, both keys, the fresh challenge
and the hello. Each part carries its length. The greeting supplies the
dialer's key and proof. A [frame](frame.ts) carries the challenge and a
count. The transport supplies the sender. Unexpected fields or trailing
data can fail a strict read. If a message contradicts a mark, the link
can [disable the channel](compare.ts) and its dependents until the next
hello. Tripping a guard refuses the link.
