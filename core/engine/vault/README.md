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

## How do I keep a secret?

On the Mac that runs Spwn, with the app open:

1. `spwn vault add deploy-token` shows a field on this Mac. Type or paste the
   value and choose Save. The field hides it. Nothing is typed in the terminal.
2. `spwn vault list` names it. No command shows a value.
3. `spwn vault grant deploy-token --to build` asks for Touch ID or the account
   password, then records your approval for the machine `build` that exists now.
4. `spwn vault revoke deploy-token --from build --yes` ends it.

**No build of Spwn hands the value to a machine yet.** A grant records your
approval and nothing uses it at start. The help, the plan, the prompt and the
answer say so. Check [what this leaves open](#what-does-the-vault-not-protect-against)
before you keep a real value.

## Where can a value go?

Vault calls are local. Each refuses a caller of the link with `vault.far`,
planned or run. The value is never an argument, an answer, a row of the
memory or a line of the log. It goes from the field to the keychain.

### What does the journal say?

Adding, granting, revoking and removing each leave a line in the
[journal](../../../primitives/journal/README.md) with the name of the secret and of
the machine. A name the vault does not know is left out of it. A paired Mac
that reads the journal sees the line, its time and how it ended. In place of
both names it reads “a secret, named only on its own Mac”. An act of another
brick that reaches the vault and does not declare it leaves that sentence in its line
for every reader.

### What can refuse a value?

The [field](internal/infrastructure/entry/entry.ts) is shown by the
[native door](../../../native/door/README.md#how-does-local-entry-work) to the person at the
console. It closes itself after a minute. Until you answer a field or an
approval, the other changes you ask of Spwn wait and can give `engine.busy`.
A field closed or saved empty gives `vault.blank` and keeps nothing.

A plan checks that a field and a keychain are
there and asks for nothing. Without a field, as on Linux or away from the
console, plan and use refuse with `vault.no-field`. Without a keychain they
refuse with `vault.no-keychain`. A locked keychain is said as `keychain.locked`
before anything changes: unlock it, then run again. No build reads a sign-in
yet. The call still accepts `--from-sign-in`, refuses it with `vault.no-sign-in`, and no help offers it.

The [door](../../../native/door/README.md#what-does-the-keychain-keep) reads the item back
and compares it with what you typed before `vault add` reports success. The
value read back stays in the door. A difference gives `vault.no-keychain`.
So does an item that was added and could not be read back. The refusal names
the item left in the keychain. Run `spwn vault remove <name> --yes` to clear it.
An item that appeared under the name while you typed is left as it is and
`vault.appeared` says so. Your value is not kept.

The [book](internal/application/store.ts) in `vault.book` and its dump
hold names, kinds, addition times and grants. They contain no vault
value. Use a name in commands, never the secret itself. An opened
[value](../../kernel/secret/README.md) normally prints and serializes
as its label. Keep names and grant lists private too.

## What does a grant authorize?

A grant is of **one creation** of a machine, its id and when it was made. A
machine deleted and made again under the same id is another one. It holds
no grant, even if the cleanup of the first failed. The listing shows only the
grants of machines that still exist. Granting again asks you and replaces what
the earlier machine left.

Every new grant needs a known local machine and a fresh approval here.
A duplicate is refused. The [presence prompt](internal/infrastructure/presence/presence.ts)
uses LocalAuthentication through `/usr/bin/osascript` with the reason as
an argument. It can appear under a generic program name. Check the
requested secret and machine before approving with Touch ID or the
account password. Reject an unexpected prompt. Cancellation or failed
authentication can decline the grant. An unavailable or unrecognised
answer can cause `vault.no-presence`. So does a machine replaced while you
were asked. A machine deleted meanwhile gives `vault.unknown-machine`.

The internal [delivery](internal/application/vault.ts) checks the caller, the
machine, the [accounts rule](../rules/README.md), the grant and the creation,
and the creation again once the value is read. A revoke asked first is written
first. It cannot take back a copy already delivered. No build hands the
value to a machine yet; the first must hand it as the
[private input](../../extension/machine.ts) of a command, never as one of its words
or its environment. A grant an older build
wrote without a creation reaches no machine. Grant it again.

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

An add stores the item first, then records it with no grants. If the
book write fails, the name can be absent from the listing. Retrying gives
`vault.duplicate` and cannot overwrite the item. A book entry missing its item
cannot receive a new grant or supply a value.

Removal first marks the name in `vault.book` with an empty document
under `removing.<name>`. It drops that item, writes the remaining
entries and clears the marker last. Until then, grants still in the
listing cannot release the item, even if it reappears. A failed
operation can leave a change behind. Check the listing after a failure.

To discard the affected item and its grants, review
`spwn vault remove <name> --plan`. Confirm with `--yes` for that
name only, even if only the item or marker remains. Retry that removal
after an interruption. If both stores are clear, removal reports
`vault.unknown`. Add the value again and approve new grants as needed.
See the [restart cases](specs/vault/interruption/).

## Before reusing a machine id

Deletion can succeed even when [cleanup fails](../../machine/machine/internal/infrastructure/own/forget.ts).
The **“some of its records kept”** warning means that grants may remain in the
book. Cleanup also [skips an id already in use again](../../kernel/record/forgotten.ts).
Such a grant reaches no machine and the listing leaves it out. To take it out
of the book, run `spwn vault revoke <secret> --from <id> --yes`. Use the entry
name, never its value.

Creations are told apart by the second they were recorded in. Setting the
clock of the Mac back could give two machines the same one.

See [revocation](internal/application/vault.ts) and the [cleanup specs](specs/vault/forgotten/).
[Trust boundaries](../../../docs/concepts/trust.md) explains what depends on local state.

## What can the keychain refuse?

The [adapter](internal/infrastructure/keychain/keychain.ts) targets `Library/Keychains/login.keychain-db` under the configured
home. Each value is a generic password named `vault.<name>` under the
channel's service. [Native access](../../../native/door/README.md#what-does-the-keychain-keep)
passes the bytes in-process without asking to unlock the keychain.
The field, the keychain and presence require macOS. To learn whether an
item exists, the adapter asks for a status and no data. No value is read
for a plan, an approval or a removal.

- Reads and writes can fail with `keychain.locked`. A removal looks first
  and stops there too, before it changes anything. A missing item can
  count as removed. A missing keychain is a failure and can leave an
  uninstall warning.
- A build's signing identity and identifier can affect read access.
  Ad hoc builds may lose it. The program's path can affect deletion.
  Access failures appear as `keychain.untrusted`, which names the item to
  remove in Keychain Access. Any other number macOS answers is said as it
  is, with `vault.no-keychain`. Before replacing
  an item, the adapter tries to read it and stops on a refusal other
  than item absence.
- The [error screen](internal/infrastructure/keychain/screened.ts)
  removes known values and matching words of at least four bytes.
  Shorter fragments can survive. Keep diagnostics private.

The internal forget operation used by uninstall and fresh reset targets
**every matching item of the channel service**, including non-vault
items. It can fail partway through. A remote request cannot invoke it.

## What does the vault not protect against?

**Any program running as you.** Treat every value here as readable by the other
programs of your account. The items lie in your login keychain, and Spwn has no
signed helper that alone could open them. macOS may ask before another
program reads an item. Do not count on it. Such a program can also:

- replace or delete an item, which the engine then takes for yours;
- write a grant in the book, which the engine then trusts;
- ask the open app for a field or an approval, or draw a window that looks like either.

Answer a field or a prompt only when you just asked for it.

The vault does not protect either:

- a value you pasted, which stays on the clipboard;
- the [copies left in memory](#what-stays-in-memory);
- anything from an administrator of the Mac;
- a value a machine was given, which it can keep or send on.

## What stays in memory?

The vault overwrites its own copies of a value once the keychain answered:
the bytes the field handed over, the value it held and the copy it gave the
door. It does the same with the bytes it reads from the keychain.

It cannot overwrite the rest. The runtime may move or copy a buffer and leaves
the old bytes until it reuses them. macOS holds the text of the field and the
data of the keychain in objects Spwn can only release. Memory can also reach
swap or a crash dump of the engine. A value delivered is for its receiver to
overwrite.

[Contract](specs/vault/contract/), [entry](specs/vault/entry/), [creation](specs/vault/living/)
and [screening](specs/vault/secrets/) tests use doubles. The [adapter case](../../../specs/adapters/security/keychain.guest.test.ts)
and `make mac-real` need isolated guests and disposable keychains.
Real prompts and the hidden field remain [manual acceptance cases](../../../specs/acceptance/vault/).
A passing model test establishes neither the prompt's identity nor that
the field appears on a real screen.
