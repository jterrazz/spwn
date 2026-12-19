# link

Two engines talking: the door, the hello, the verdict per channel, and the far Macs this Mac dialed.

## Owns

- The [exchange between engines](internal/application/link.ts), from the initial
  challenge through the comparison of the two hellos.
- [Incoming calls](internal/application/answering.ts), [active peers](internal/application/peers.ts)
  and the [transport](internal/infrastructure/door/).

## Never

- Pairs a device just because the transport reached it.
- Runs a local-only handler or forwards a call on an unavailable channel.

## Why is a remote call unavailable?

1. Check that [device trust](../device/README.md) still holds on the receiving Mac.
2. Check the [link comparison](../../kernel/channel/README.md). A guard can refuse
   the connection. Other differences can leave just part of the program available.
3. Check the [call](../../../docs/reference/commands.md) and the target.
   A call that can travel may still refuse particular inputs.

The [channel specs](specs/link/channels/) and [frame specs](specs/link/frames/)
exercise those checks on doubles. A transport test alone cannot establish consent.
