# vault

The secrets this Mac keeps, and the machines each is handed to once their owner approved it.

## Owns

- A [book](internal/domain/book.ts) of names and grants and a
  [keychain adapter](internal/infrastructure/keychain/keychain.ts) for the values.
- [Adding, granting, revoking and removing](internal/application/vault.ts) under the
  vault's checks, and [handing a value](internal/application/handing.ts) to a machine.

## Never

- Returns a secret value in the public listing.
- Treats a paired Mac as the owner present here.

## How do I keep a secret?

On the Mac that runs Spwn, with the app open:

1. `spwn vault add deploy-token` shows a field on this Mac. Type or paste the
   value and choose Save. The field hides it. Nothing is typed in the terminal.
2. `spwn vault list` names it. No command shows a value.
3. `spwn vault grant deploy-token --to build` asks for Touch ID or the account
   password, then puts the value in the memory of the machine `build` that exists now.
4. In `build`, a program reads it from its file. The answer of the grant gives this line:
   `DEPLOY_TOKEN="$(cat /run/spwn/deploy-token)" your-program`. In Spwn Next the
   folder is `/run/spwn-next`.
5. `spwn vault revoke deploy-token --from build --yes` deletes the copy and ends the
   approval.

To change a value, remove the secret, add it and approve each machine again.
Check [what this leaves open](#what-does-the-vault-not-protect-against)
before you keep a real value.

## How does a machine hold a value?

| Question           | Answer                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| When is it handed? | Once you approve, if the machine runs. Then after every start or restart Spwn makes, at night too, with nobody asked.                                                          |
| By which road?     | The [input](../../extension/machine.ts) of one [fixed command](internal/domain/placing.ts). The value is never a word of it, nor a variable. The secret's name is a word.      |
| Where is it?       | In a file only the machine's user can read, in a folder of `/run` that Spwn makes as root for that user alone. Its administrator can read it too.                              |
| For how long?      | Until you revoke it, remove the secret or stop the machine. Logging out of the machine leaves it there. A machine restarted from inside loses it until Spwn restarts it.       |
| Is it there now?   | `spwn vault list` asks each machine that runs whether the file is there, and never opens it.                                                                                   |
| Is it on a disk?   | Spwn writes it in memory and refuses a machine whose swap is on. Swap turned on later, a `tart suspend` you run yourself, or the swap of this Mac can put that memory on disk. |
| Which machine?     | A Linux machine of this Mac that is [proved to be Spwn's own](../../machine/machine/README.md). The proof is read again just before the value goes.                            |
| And a paired Mac?  | Nothing leaves this Mac. A start asked from another device hands nothing and tells whoever asked it. Restart the machine here.                                                 |

The folder is not in `/dev/shm`. There, systemd deletes the files of a user once their last
login ends, and Spwn opens and ends a login at every start. The one step run as root is
fixed and holds no name of a secret. Anything an earlier build left in `/dev/shm` is
deleted with the next copy of that secret, handed or taken back.

`spwn vault list` says one of four things of each copy: `ready on the machine`,
`lost, given again at the next start`, `given at the next start` for a stopped
machine, or `not read` when it did not answer or could not be proved. Every machine is
asked at once, and the list waits [5 seconds](internal/application/handing.ts) for them all. Spwn does not
hand a lost copy again by itself. Run `spwn machines restart <machine>`.

An approval written by an earlier Spwn hands nothing. The list says so beside the secret,
with the command that approves the machine again.

A value that could not be handed never stops a machine from starting. A locked
keychain is one reason: macOS is asked with its prompts off, so nobody has to be
there. The start says so, and the open app shows a notice with the machine and the reason, or how many secrets did not arrive and
every reason when several failed. Solve it, then run
`spwn machines restart <machine>`.

`vault.unproved-machine`, `vault.unfit-machine` and `vault.unreached-machine` refuse
an approval before you are asked. A macOS machine is unfit: it has no folder of its
user in memory.

## Where can a value go?

Vault calls are local. Each refuses a caller of the link with `vault.far`,
planned or run. The value is never an argument, an answer, a row of the
memory or a line of the log. It goes from the field to the keychain, and from there to
the machines you approved.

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
and compares it with what you typed before `spwn vault add` reports success. The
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
the earlier machine left. An approval recorded by a build that handed no value hands
none now. Approve that machine again.

Every new grant needs a known local machine and a fresh approval here.
A duplicate is refused. The [presence prompt](internal/infrastructure/presence/presence.ts)
uses LocalAuthentication through `/usr/bin/osascript` with the reason as
an argument. It can appear under a generic program name. Check the
requested secret and machine before approving with Touch ID or the
account password. Reject an unexpected prompt. Cancellation or failed
authentication can decline the grant. An unavailable or unrecognised
answer can cause `vault.no-presence`. So does a machine replaced while you
were asked. A machine deleted meanwhile gives `vault.unknown-machine`.

The [hand-over](internal/application/handing.ts) checks the caller, the machine, the
[accounts rule](../rules/README.md), the grant and the creation, then the creation and
the proof again once the value is read. A revoke asked first is done first.

A revoke deletes the machine's copy, then ends the approval. If the machine does
not answer, the approval ends all the same, the command ends 1 and says to stop the
machine: the copy goes with its memory. **What a program already read stays with it.**
Change the secret at its service to end that.

## What survives a change?

| Successful change          | Result                                                           |
| -------------------------- | ---------------------------------------------------------------- |
| Revoke one grant           | Delete that machine's copy. Keep the value and the other grants. |
| Remove an entry            | Delete the copies, the keychain item, then the book entry.       |
| Rename a machine           | Keep grants under the stable machine id.                         |
| Clean up a deleted machine | Drop grants for its unused machine id.                           |

A [rename](../../machine/machine/internal/infrastructure/own/host.ts) changes
the display name. The [fleet](../../machine/machine/internal/application/fleet.ts)
still supplies the original id. If `dev` becomes `builder` and `spwn vault list`
shows `dev`, use `--from dev` for revocation. Using the new display name can
give `vault.not-granted`.

[Uninstall](../engine/internal/application/uninstall.ts) asks to remove the
channel's keychain items last. Check the reported leftovers if the keychain
could not be reached.

### What if the book cannot be read?

Every command that needs it answers `vault.book-unread` and quotes nothing of it.
`spwn vault list` still names each removal that began and did not end.
The values stay in the keychain. Its repair says how to set the book aside and add
the names again. The mark of a removal is never set aside. Run that removal again.

### What if one write fails?

An add stores the item first, then records it with no grants. If the
book write fails, the name can be absent from the listing. Retrying gives
`vault.duplicate` and cannot overwrite the item. A book entry missing its item
cannot receive a new grant or supply a value.

Removal first marks the name in `vault.book` with an empty document
under `removing.<name>`. It deletes the machines' copies, drops that item, writes the remaining
entries and clears the marker last. Until then, grants still in the
listing cannot release the item, even if it reappears. A failed
operation can leave a change behind. Check the listing after a failure.
`spwn vault list` names every removal that began and did not end under
`unfinished`, with each machine that still holds a copy, or could not be read,
and the command that finishes it.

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
[Trust boundaries](../../../../docs/concepts/trust.md) explains what depends on local state.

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
- a value a machine holds: every program of its user and its administrator can read,
  keep or send it.

## What stays in memory?

The vault overwrites its own copies of a value once the keychain answered:
the bytes the field handed over, the value it held and the copy it gave the
door. It does the same with the bytes it reads from the keychain.

It cannot overwrite the rest. The runtime may move or copy a buffer and leaves
the old bytes until it reuses them. macOS holds the text of the field and the
data of the keychain in objects Spwn can only release. Memory can also reach
swap or a crash dump of the engine. Uninstalling Spwn takes no copy back from a machine
that runs: stop your machines first.

[Contract](specs/vault/contract/), [entry](specs/vault/entry/), [creation](specs/vault/living/)
and [screening](specs/vault/secrets/) tests use doubles. The [adapter case](../../../../specs/adapters/security/keychain.guest.test.ts)
and `make mac-real` need isolated guests and disposable keychains.
Real prompts and the hidden field remain [manual acceptance cases](../../../../specs/acceptance/vault/).
A passing model test establishes neither the prompt's identity nor that
the field appears on a real screen.
