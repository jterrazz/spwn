# vault

The secrets this Mac keeps, and the grant of a name to a machine, never of a value.

## Owns

- A [book](internal/domain/book.ts) of names and grants and a
  [keychain adapter](internal/infrastructure/keychain/keychain.ts) for the values.
- [Adding, granting, revoking, removing and delivering](internal/application/vault.ts)
  under the vault's checks.

## Never

- Returns a secret value in the public listing.
- Treats a paired Mac as the owner present here.

## What survives a change?

| Change           | Result                                                            |
| ---------------- | ----------------------------------------------------------------- |
| Revoke one grant | Keep the value and the other grants.                              |
| Remove an entry  | Remove the keychain item and then the book entry with its grants. |
| Rename a machine | Carry its grants to the new name.                                 |
| Delete a machine | Drop its grants so a replacement cannot inherit them.             |

Read [grant changes](internal/application/carried.ts) with the
[carry](specs/vault/carried/) and [forget](specs/vault/forgotten/) specs.
[Trust boundaries](../../../docs/concepts/trust.md) explains what depends on local state.
