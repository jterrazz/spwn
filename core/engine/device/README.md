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

## How do I check an SSH route?

A link saves an address after a successful build probe. **It grants no device
access and carries no general calls.** The shipped app does not open or dial
the separate [device-key transport](../link/README.md).

1. Open the matching app on the destination Mac. Its account must be reachable
   through batch SSH with a host key you already trust. The probe allows no
   prompts or forwarding and gets no inherited SSH agent environment.
2. On the Mac making the request, use `spwn preferences edit`. The [file](../../kernel/configuration/place.ts)
   is `~/.config/spwn/preferences.yaml` for Spwn and
   `~/.config/spwn-next/preferences.yaml` for Spwn Next. Use `spwn-next`
   throughout for Next. Set a host name without a user, port or options.

    ```yaml
    device-target: studio.local
    ```

3. Choose an unused label. Run `spwn devices link mini`, then
   `spwn devices list --json`. Look under `data.linked` for the saved route.
4. Run `spwn devices reach mini --json`. The current `device-target` must
   [match the stored host exactly](internal/domain/target.ts).
   Check `data.answers`. A failed probe can return `false`.
5. To drop this route, check that `mini` names only the link, then run
   `spwn devices forget mini --confirm mini`. If a link and a paired key
   share that name, `device.ambiguous` keeps both. Forgetting the route
   leaves SSH authorization unchanged.

The [linking cases](specs/device/linking/) cover failed probes and name conflicts.

## When is a device trusted?

Pairing asks the local owner to approve a key and channels. The book must
match its keychain record and each trusted entry must have a valid seal.
An unreadable anchor leaves the book unchecked. It blocks pairing and
forgetting a paired key. If the book is marked changed, a new pairing
starts a new book. Inspect broken entries before pairing again.

The engine remembers the highest verified generation only while running.
After restart, rolling back both the book and its matching keychain record
together can go undetected. Protect both. The engine supplies the
[Mac operations](../engine/internal/infrastructure/devices/devices.ts).
The [link between engines](../link/README.md) owns the conversation between the two engines.

Read the [pairing](specs/device/pairing/), [book](specs/device/book/) and
[anchor](specs/device/anchor/) specs alongside the [trust boundaries](../../../docs/concepts/trust.md).
