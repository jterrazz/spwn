# device

Who holds a key this Mac paired with: the book, its seal, pairing and forgetting.

## Owns

- The [book](internal/domain/book.ts) of devices trusted on this Mac and the
  [checks](internal/application/trust.ts) that tie it to the keychain.
- [Pairing and forgetting](internal/application/device.ts), including the check
  for the owner at this Mac.
- The [address](internal/application/addresses.ts) used to reach a linked device.

## Never

- Infers trust from an address or from a connection that succeeded earlier.
- Grants a remote request permission to pair another device.

## What hardware can I see?

For This Mac, `devices.show` asks the local system for `chip` (model if
the chip name is unavailable), logical `cores`, `memoryBytes` and
`uptimeSeconds`. Each field can be absent independently. Showing another
device reads its saved details without probing either computer.

## How do I check an SSH route?

A link saves an address after a successful build probe. **It grants no device
access and carries no general calls.** The shipped app does not open or dial
the separate [device-key transport](../link/README.md).

1. Open the matching app on the destination Mac. Its account must be reachable
   through batch SSH with a host key you already trust. The probe allows no
   prompts or forwarding and gets no inherited SSH agent environment.
2. On the Mac making the request, edit the preferences with
   [`spwn preferences edit`](../../../../apps/cli/README.md#what-works-with-the-app-closed).
   The [file](../../kernel/configuration/place.ts)
   is `~/.config/spwn/preferences.yaml` for Spwn and
   `~/.config/spwn-next/preferences.yaml` for Spwn Next. Use `spwn-next`
   throughout for Next. Set a host name without a user, port or options.
   A tailnet DNS name can also work. The limit is 253 characters in total
   and 63 per label. Use ASCII letters, digits and internal dashes.

    ```yaml
    device-target: mini.local
    ```

3. Choose an unused label of up to 63 lowercase letters, digits and dashes,
   starting with a letter. Names of broken or unchecked entries are reserved
   too. Run `spwn devices link mini`, then
   `spwn devices list --json`. Look under `data.linked` for the saved route.
4. Run `spwn devices reach mini --json`. The current `device-target` must
   [match the stored host exactly](internal/domain/target.ts).
   Check `data.answers`. A failed probe can return `false`. Reach probes
   once without updating the saved route. Removing the preference blocks
   even a previously saved destination.
5. To drop this route, check that `mini` names only the link, then run
   `spwn devices forget mini --confirm mini`. If a link and a paired key
   share that name, `device.ambiguous` keeps both. Forgetting the route
   leaves SSH authorization unchanged.

`device.addresses` keeps the local label and SSH target. A normal reset
retains them. The engine neither writes the preference nor opens a listener
for it. Configure each direction separately.

The [linking cases](specs/device/linking/) cover failed probes and name conflicts.

## When is a device trusted?

Use `spwn devices key` on the other Mac for its public line and fingerprint.
Only the public line belongs in `spwn devices pair <name> --key <line>`. Pairing
accepts complete P-256 or Ed25519 public key blobs. The parser rejects a
malformed key without repeating the supplied key. Never enter private key
material. The link's signed hello requires P-256 even when pairing accepts
another key type.

**Omitting `--channels` selects every available family of remote calls.**
An empty list does too. To restrict access, give a comma-separated list of
distinct, known channels. No channel opens the local `devices` calls.
The local owner approves the name, fingerprint and channels at each pairing
through a fresh system prompt. Pairing refuses this Mac's own key and
duplicate trusted names or fingerprints. It requires no code from the peer.

`spwn devices link`, `pair`, `forget` and `key` take `--plan`. It names the host, the key
and channels, or which of a route and an admission would go. It is refused
where the act would be. It connects to nothing, asks nobody and writes nothing.
A plan and a read look for this Mac's key and never make it. On a Mac that
holds none, the plan of a pairing says so as a step. `spwn devices key` makes it,
since its owner asks for the key to give it, and answers whether it was `made`
now. Its plan says so before. Of several askings at once, one alone makes it.

Opening the engine on a Mac makes the key too, to write its public line for
ssh. So the first `--plan` on a Mac usually finds a key: the opening made it,
not the plan.

A plan and its act say the same for the same state. `spwn devices link` names a Mac,
never its host, so it asks once with the host of `device-target`. A script needs
`--yes`, which accepts the host kept then, and the answer names it.

A plan and a question carry a mark, `seen`, of the host of a link, the key and the
families of a pairing, or what a forgetting takes. A face sends it back with the
word. If any of them changed since, nothing runs and `device.changed` asks again
with what is there now. A word with no mark, as a script sends, is held to
none. The sheet of a pairing always says what is let in, and who is let go when
the list starts again.

### What can leave the pairing book out of sync?

The `device.book` record holds names, fingerprints, channels, pairing times
and seals. It stores no peer key. The book must match `device.head` in the
login keychain and each trusted entry needs this Mac's signature.
Pairing the same name or fingerprint again can replace a broken seal.
An unreadable anchor leaves the book unchecked. So does one written by a build
of Spwn signed otherwise, even in an open keychain. Either blocks pairing and
forgetting a paired key. If the book is marked changed, a new pairing
starts a new book. Inspect broken entries before pairing again.

Pairing and forgetting write the head before the book. An interruption
can leave a mismatch and block admission. Forgetting a key withdraws
admission once written. An older copy of the book alone cannot restore it.
The head covers a generation and digest. At `2^53` the counter stops and
the digest distinguishes later versions. A higher head is invalid.

The engine remembers the highest verified generation only while running.
A lower book or head can cause `device.rolled-back` on local access and
`device.unpaired` during admission.
After restart, rolling back both the book and its matching keychain record
together can go undetected. Protect both. The engine supplies the
[Mac operations](../engine/internal/infrastructure/devices/devices.ts).
The device adapter requires the Secure Enclave and a private `0600` file
in state. It creates a key only when `device.key` is absent. It reads up to
8 KiB without following links and verifies the wrapping against the public
point digest. An invalid, truncated or foreign wrapping can cause
`device.no-key`. It is not replaced automatically. Linux and Macs without
the necessary enclave support cannot make that key or pair a peer.

## What would a remote call need?

The [link protocol](../link/README.md) checks a peer's admission on each
invocation. The [door](internal/application/door.ts) refuses a missing or
untrusted key, a denied channel or a local-only call before dispatch.
Even an eligible call can be refused for a local path. The handler gets
the name this Mac assigned. The book compares fingerprints without stopping
at the first differing byte. A device cannot dismiss its own finding remotely.

The [Mac acceptance cases](../../../../specs/acceptance/pending.txt) include
checks that the pairing specs on doubles cannot establish.

Read the [pairing](specs/device/pairing/), [book](specs/device/book/) and
[anchor](specs/device/anchor/) specs alongside the [trust boundaries](../../../../docs/concepts/trust.md).
