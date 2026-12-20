# link

Two engines talking: the door, the hello, the verdict per channel, and the far Macs this Mac dialed.

In this build, the app neither opens nor dials the device-key transport.
The separate SSH route probes build compatibility only.

## Owns

- The [exchange between engines](internal/application/link.ts), from the initial
  challenge through the comparison of the two hellos.
- [Incoming calls](internal/application/answering.ts), [active peers](internal/application/peers.ts)
  and the [transport](internal/infrastructure/door/).

## Never

- Pairs a device just because the transport reached it.
- Runs a local-only handler or forwards a call on an unavailable channel.

## What can a link do today?

The [owner's SSH client](internal/infrastructure/door/owner.ts) starts
`spwn-engine connect` from the matching app on the destination. It looks in
`~/Applications` first, then `/Applications`. The [helper](../../../app/engine/connected.ts)
accepts just a `build` request and asks the running engine to check compatibility.
A successful probe returns a build mark. No general request or device key
admission goes through this route. See [setting up the probe](../device/README.md#how-do-i-check-an-ssh-route).

## What do the protocol tests establish?

1. A peer proves its key in the hello. [Device trust](../device/README.md)
   is checked again for each frame. A stale challenge or repeated count
   can cause `link.replayed`.
2. [Channel comparison](../../kernel/channel/README.md) can refuse the link
   or leave some channels off. The protocol can still answer `link.describe`
   after a guard refusal to explain the difference.
3. [Eligible calls](../../../docs/reference/commands.md) also need a channel
   the device was granted. An input naming a path local to the receiving Mac
   can still make the call local-only.

The [channel](specs/link/channels/), [hello](specs/link/hello/) and
[frame](specs/link/frames/) cases run on doubles. A guest's own SSH
[connection](specs/link/guest/) uses a pinned host key and is separate from
both the owner’s compatibility probe and the protocol between devices.
