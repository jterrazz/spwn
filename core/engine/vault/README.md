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
a CLI argument. An add plan checks the input and storage
capabilities without prompting or requesting a value. A build without
the requested input refuses both plan and use with `vault.no-field` or
`vault.no-sign-in`. A build without a store refuses with `vault.no-keychain`.

The [input adapters](internal/infrastructure/entry/entry.ts) accept a
secure field on the local console or an explicit `github` handoff from
a local provider. The provider must offer a separate availability check
and transfer a private byte buffer. Neither path runs a command. An
empty submission is refused. Cancellation and unavailable input keep
nothing. The [engine](../engine/composition.ts) must supply each adapter
before the corresponding input can be used.

The [book](internal/application/store.ts) in `vault.book` and its dump
hold names, kinds, addition times and grants. They contain no vault
value. Use a name in commands, never the secret itself. The value comes
from a local adapter outside the request and response. An opened
[value](../../kernel/secret/README.md) normally prints and serializes
as its label. Keep names and grant lists private too.

## What does a grant authorize?

Every new grant needs a known local machine and a fresh approval here.
A duplicate is refused. The [presence prompt](internal/infrastructure/presence/presence.ts)
uses LocalAuthentication through `/usr/bin/osascript` with the reason as
an argument. It can appear under a generic program name. Check the
requested secret and machine before approving with Touch ID or the
account password. Reject an unexpected prompt. Cancellation or failed
authentication can decline the grant. An unavailable or unrecognised
answer can cause `vault.no-presence`.

The [engine](../engine/composition.ts) exposes delivery internally.
No shipped startup path requests it. Revocation stops the next grant
check from succeeding. It cannot retrieve a copy already delivered.
The [accounts rule](../rules/README.md) can also refuse delivery.

## What survives a change?

| Successful change          | Result                                                            |
| -------------------------- | ----------------------------------------------------------------- |
| Revoke one grant           | Keep the value and the other grants.                              |
| Remove an entry            | Remove the keychain item and then the book entry with its grants. |
| Rename a machine           | Keep grants under the stable machine id.                          |
| Clean up a deleted machine | Drop grants for its unused machine id.                            |

A [rename](../../machine/machine/internal/infrastructure/own/host.ts) changes
the display name. The [fleet](../../machine/machine/internal/application/fleet.ts)
still supplies the original id. If `dev` becomes `builder` and `spwn vault list`
shows `dev`, use `--from dev` for revocation. Using the new display name can
give `vault.not-granted`.

[Uninstall](../engine/internal/application/uninstall.ts) asks to remove the
channel's keychain items last. Check the reported leftovers if the keychain
could not be reached.

### What if one write fails?

With input adapters supplied, `vault add` validates the name and kind,
rejects duplicates and refuses an empty value. It stores the keychain
item first and then records it with no grants. `vault remove <secret> --yes`
also changes the keychain first. A refusal there stops the book write.
A later failure or interruption can leave an item without a record or
a record and grants without an item. Check both before retrying.

## Before reusing a machine id

Deletion can succeed even when [cleanup fails](../../machine/machine/internal/infrastructure/own/forget.ts).
The **“some of its records kept”** warning means that grants may remain. Cleanup also
[skips an id already in use again](../../kernel/record/forgotten.ts).
Run `spwn vault list` and resolve any remaining grants before reusing the id.
Use the id from the list in `spwn vault revoke <secret> --from <id> --plan`.
Use the entry name, never its value. Revoke with `--yes` in place of `--plan`
and check the list again.

See [revocation](internal/application/vault.ts) and the [cleanup specs](specs/vault/forgotten/).
[Trust boundaries](../../../docs/concepts/trust.md) explains what depends on local state.

## What can the keychain refuse?

Spwn targets `Library/Keychains/login.keychain-db` under the configured
home. Each value is a generic password named `vault.<name>` under the
channel's service. [Native access](../../../native/door/README.md#what-does-the-keychain-keep)
passes the bytes in-process without asking to unlock the keychain.
The shipped adapters for keychain and presence require macOS.

- Reads and writes can fail with `keychain.locked`. A lock need not
  prevent deletion. A missing item can count as removed. A missing
  keychain is a failure and can leave an uninstall warning.
- A build's signing identity and identifier can affect read access.
  Ad hoc builds may lose it. The program's path can affect deletion.
  Access failures can appear as `keychain.untrusted`. Before replacing
  an item, the adapter tries to read it and stops on a refusal other
  than item absence.
- That check cannot prevent another program running as you from
  replacing or deleting an item. It can also change the book. Access
  to a value can then follow a grant you never gave.
- The [error screen](internal/infrastructure/keychain/screened.ts)
  removes known values and matching words of at least four bytes.
  Shorter fragments can survive. Keep diagnostics private.

The internal forget operation used by uninstall and fresh reset targets
**every matching item of the channel service**, including non-vault
items. It can fail partway through. A remote request cannot invoke it.

[Contract](specs/vault/contract/) and [screening](specs/vault/secrets/)
tests use doubles. The [adapter case](../../../specs/adapters/security/keychain.guest.test.ts)
and `make mac-real` need isolated guests and disposable keychains.
Real prompts and the hidden field remain [manual acceptance cases](../../../specs/acceptance/vault/).
A passing model test establishes neither the prompt's identity nor the
availability of a field in the app.
