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

## Where can a value go?

Vault calls are local. Delivery rejects a request from a link and checks the
local machine and its grant again before opening a value. The value is never
a CLI argument. The [shipped engine](../engine/composition.ts) supplies neither
a field for entering it nor a reader for an existing sign-in. A `vault add`
plan can describe those steps, but the [missing adapters](internal/infrastructure/absent/absent.ts)
refuse them with `vault.no-field` or `vault.no-sign-in`.

## What survives a change?

| Successful change          | Result                                                            |
| -------------------------- | ----------------------------------------------------------------- |
| Revoke one grant           | Keep the value and the other grants.                              |
| Remove an entry            | Remove the keychain item and then the book entry with its grants. |
| Rename a machine           | Carry its grants to the new name.                                 |
| Clean up a deleted machine | Drop grants for its unused machine id.                            |

[Uninstall](../engine/internal/application/uninstall.ts) asks to remove the
channel's keychain items last. Check the reported leftovers if the keychain
could not be reached.

## Before reusing a machine id

Deletion can succeed even when [cleanup fails](../../machine/machine/internal/infrastructure/own/forget.ts).
The **“some of its records kept”** warning means that grants may remain. Cleanup also
[skips an id already in use again](../../kernel/record/forgotten.ts).
Run `spwn vault list` and resolve any remaining grants before reusing the id.
Preview a revocation with `spwn vault revoke <secret> --from <machine> --plan`.
Use the entry name, never its value. Revoke with `--yes` in place of `--plan`
and check the list again.

Read [grant changes](internal/application/carried.ts) with the
[carry](specs/vault/carried/) and [forget](specs/vault/forgotten/) specs.
[Trust boundaries](../../../docs/concepts/trust.md) explains what depends on local state.
