# link

Two engines talking: the door, the hello, the verdict per channel, and the far Macs this Mac dialed.

In this build, the app neither opens nor dials the device-key transport.
The separate SSH route probes build compatibility only.

## Owns

- The [exchange between engines](internal/application/link.ts), from the initial
  challenge through the comparison of the two hellos. [Composition](composition.ts)
  supplies a fresh draw from the system for each challenge.
- [Incoming calls](internal/application/answering.ts), [active peers](internal/application/peers.ts)
  and the [transport](internal/infrastructure/door/).

## Never

- Pairs a device just because the transport reached it.
- Runs a local-only handler or forwards a call on an unavailable channel.

## What can a link do today?

The [owner's SSH client](internal/infrastructure/door/owner.ts) starts
`spwn-engine connect` from the matching app on the destination. It looks in
`~/Applications` first, then `/Applications`. The [helper](../../../../apps/engine/connected.ts)
accepts just a `build` request and asks the running engine to check compatibility.
A successful probe returns a build mark. No general request or device key
admission goes through this route. See [setting up the probe](../device/README.md#how-do-i-check-an-ssh-route).

The account's SSH configuration must work without prompts or an inherited
agent environment. The system client runs in batch mode, insists on an
existing trusted host key, disables agent forwarding and clears forwards.
It sets a five-second connection timeout. The caller signals cancellation
after ten seconds. These limits do not establish an end-to-end response
time across Macs.

The helper [checks the socket and its directory](../../../../apps/engine/dialled.ts)
for the destination user. It asks `engine.judge` about its **own** extension
mark and closes the socket. The caller expects a successful exit and one
mark line on stdout. Extra output can fail the probe. A reply is no proof
that the calling Mac runs the same build. [Device answers](../device/internal/application/addresses.ts)
omit SSH diagnostics. The probe installs no listener and edits neither SSH
nor Tailscale settings.

## How does a guest reach this Mac?

The engine asks the sshd of a guest for [one socket](internal/infrastructure/door/inward.ts), over a
connection it opened itself. Each connection a program makes there comes back as a channel. The
channel is read only as fast as it is asked for, and ends when 4 MiB wait for its reader. The
[door of a machine](../../machine/machine/README.md#how-does-a-machine-ask-spwn) decides when
it opens and who calls.

**What a guest sends is taken as hostile.** One [guard](internal/infrastructure/door/guarded.ts)
stands on every connection to a guest, for the door and for commands:

- A packet size under 4 KiB, bytes on a stream nobody asked for, bytes after the end or past the
  window end the connection.
- Past 64 standing channels, the next one is refused and the connection stands.
- A channel is believed to have 4 MiB of room at most, so that is what waits for a guest that reads
  nothing. Past 64 MiB waiting to leave in all, the connection ends.
- The engine [spends a tenth](internal/infrastructure/door/pace.ts) of its time on one door and a
  quarter on all, from the first byte of the dial. Commands have a half and three quarters. What
  comes faster waits in the guest, a second at most between two readings.
- A guest that takes under a hundredth of the time does not wait for what the others spent, so an honest one opens
  beside hostile ones. The hundredth is kept by the machine: hanging up and being dialed again renews nothing, and two machines
  that share a host key share no time.
- While a [session the engine allowed](../../../../apps/engine/session.ts) crosses a door, that door has
  the share of a command, so a copy through it is not slowed. What is
  [written to a guest](internal/infrastructure/door/paid.ts) is paid out of the same share.
- A connection that was closed and does not end is cut [a few seconds later](internal/infrastructure/door/life.ts).

The same guard stands on a Mac that is dialed by a paired one, with the share of a command.

## What do the protocol tests establish?

1. A peer proves its key in the hello. [Device trust](../device/README.md)
   is checked again for each frame. A stale challenge or repeated count
   can cause `link.replayed`.
2. [Channel comparison](../../kernel/channel/README.md) can refuse the link
   or leave some channels off. The refusal names the Mac whose Spwn is older.
   The protocol can still answer `link.describe` after a guard refusal.
3. [Eligible calls](../../../../docs/reference/commands.md) also need a channel
   the device was granted. An input naming a path local to the receiving Mac
   can still make the call local-only.

The [channel](specs/link/channels/), [hello](specs/link/hello/) and
[frame](specs/link/frames/) cases run on doubles. A guest's own SSH
[connection](specs/link/guest/) uses a pinned host key and is separate from
both the owner’s compatibility probe and the protocol between devices.

### Which key made the request?

The [device transport](internal/infrastructure/door/key.ts) uses ssh2 with
an explicit list (Curve25519, AES-GCM, SHA-2 MACs, no compression).
It offers neither ML-KEM nor ChaCha20. The door requires strict key exchange.
It listens on a supplied address and rejects an empty host and explicit
wildcards such as `0.0.0.0`. The handshake has ten seconds. The door must
recognise a trusted P-256 key. The dialer must see the paired fingerprint
for the named Mac before signing in with its device key. A failed
connection, including a signing error, can end without closing the listener.

The [proof](internal/application/proof.ts) binds the hello to the format,
both keys and a fresh challenge. No device key means no dial. A missing,
replaced or spent challenge or mismatched proof can cause `link.unproved`
and discard the inbound session. Without a hello, expect `link.unopened`.
The book supplies the caller's name. A [frame](../../kernel/channel/frame.ts)
with an extra identity field or missing count fails with `link.bad-frame`.
The sender increments by one. The receiver requires the same challenge and
a strictly increasing count. Loss of trust drops the session and associated
peers when detected. Pairing again after that requires another hello.

### When does an answer stop working?

[Comparison](../../kernel/channel/compare.ts) uses marks and dependencies,
with no translation by build version. A different format or link mark
blocks even `link.describe`. A readable guard mismatch can still allow a
description. An unknown channel yields `link.undescribed`. This build asks
for no description: the marks decide, and the versions say which Mac to update.

- Only calls marked `far` can run. A local call (`link.local`) or disabled
  channel (`link.off`) fails before dispatch. The [path rule](../../../../specs/architecture/__setup__/declared/pathed.ts)
  requires `here` checks or a documented exception for remote inputs naming
  a place. A matching input stays local. The [device check](../device/internal/application/door.ts)
  enforces the channel grant and can also refuse with `device.here-only`.
  Only a valid frame naming a known local-only call counts as an
  [attempt](../findings/README.md).
- A person's stop and a cut line are different things. A [stop](internal/application/stopping.ts)
  goes to the far Mac as `link.stop`, on the connection that carries the
  call, and reaches a running call of that device only. The call then answers
  one of three ways: its own answer when it finished or failed by itself,
  `link.stopped` when it ended by the stop, or `link.unanswered` when
  this Mac does not know. An act that cannot stop half way is never cut. It
  runs to its end. This Mac waits ten seconds for the call and for what
  became of the stop, then closes the connection.
- A cut line, or an asker that goes away, tells the far Mac nothing, so work
  it began goes on. A call that left without an answer fails with
  `link.unanswered`, never as a refusal. Look at the far Mac before asking again.
- The hello marks a channel `link`, which says a build knows the word. An older
  Spwn has none. Its other calls work, it is sent no stop, and the answer
  says it could not be told.
- A remote refusal can return its words as `link.answered`. An answer that
  [fails decoding](internal/application/peer.ts) disables its channel and
  dependants until the next hello. A guard can close the link. Extra fields
  or wrong types can fail the read. Missing or null fields can take empty
  values.
- No third Mac is reached through the link. Reports are read again when
  listing. A matching mark says nothing about a [Library](../../../primitives/library/README.md)
  revision. A name resolves against the receiving Mac's sources. Check
  `spwn sources list` on each Mac before assuming they share the same commit.

## How does a guest login differ?

The [guest dial](internal/infrastructure/door/guest.ts) uses port 22 for
an address. Without a pinned SHA-256 fingerprint it does not connect.
Only the matching Ed25519 host key permits login as the named user with
this Mac's device key. No pairing book, password or user agent is consulted.
Each command word is quoted for the shell. An empty command or a word with
a NUL is refused. Output beyond the supplied byte limit on each stream is
discarded. Cancellation can return partial output without proving the
remote process stopped.

The [agent](internal/infrastructure/door/agent.ts) for the owner's SSH
client exposes only that device key. It neither contacts another agent nor
adds, removes or locks keys. It accepts RFC 4252 public-key login and the
host-bound variant only for a session bound by `session-bind@openssh.com`.
The binding needs a pinned guest's Ed25519 signature and must not be
forwarded. A host-bound request must match that host. A refused binding
disables further signing on the connection. The [agent cases](specs/link/agent/)
use doubles. `make guest-ssh` also checks guest login against OpenSSH.
