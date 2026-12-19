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

## When is a device trusted?

Pairing asks the owner to recognize the device. A later call still has to present
a key the current book trusts. The engine supplies the
[Mac operations](../engine/internal/infrastructure/devices/devices.ts).
The [link between engines](../link/README.md) owns the conversation between the two engines.

Read the [pairing](specs/device/pairing/), [book](specs/device/book/) and
[anchor](specs/device/anchor/) specs alongside the [trust boundaries](../../../docs/concepts/trust.md).
