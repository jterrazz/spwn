# vault

The secrets this Mac keeps, and the grant of a name to a machine, never of a value.

## Owns

- The custody of every secret of this Mac: its value in the login keychain, under the program's own service and an item `vault.<name>`, and its entry in the book, the store `vault.book` of the memory, which keeps the name, the kind, when it was kept and the machines it is granted to, never a value.
- The grant that lets a machine of this Mac use a secret by its name, given only by the owner at this Mac, asked every time, and the revoking of one.
- The delivery of a secret to a machine of this Mac, which the engine asks when it starts the machine: the composed vault hands it as `Deliver`, never as a call.
- The forgetting of every item of the program's service in the keychain, which the engine's uninstall asks: the composed vault hands it as `Forget`, never as a call, and it reaches no item of another service. The vault holds the one door to the keychain; no other part runs `security`.
- The adapters of a real Mac: the keychain, `KeychainFile` and `Login`, and the sheet that asks the owner, `Sheet`, each run through the one door to the programs of this Mac.
- It is composed by `engine`, which hands it the memory, the names of the machines of this Mac, and the doors to this Mac. The vault is in the core; how this Mac signs in to a service stays with the part of the program that owns it, and the vault only reads the sign-in, at `vault add --from-sign-in`.

## Never

- A value in a call's input: `vault add` takes a name, and the value is typed in a field this Mac shows, hidden, or read from this Mac's own sign-in, so it is in no argument, no frame and no shell history.
- A value in an answer, a stream or a dump: every answer is a name, a kind and the grants; the book keeps no value, so the memory's dump holds none; a value opened from the keychain is a `secret.Value`, which prints, formats and marshals as its name alone.
- A call of the vault answered from afar: no `vault` call is marked `Far`, so each is local and the door refuses it to every device, and a grant is never written from another Mac.
- A delivery to a machine of another Mac: the delivery is refused when the link asks it, from any device, and a machine is given a secret only while it is a machine of this Mac and the book grants it there, read again at each delivery, so a revoked grant stops the next one.

## Keeping a secret

`spwn vault add <name> [--kind password|token|key] [--from-sign-in <service>]` checks the name and the kind, takes the value, keeps it in the keychain, and only then writes the entry, so the book never names a secret the keychain does not hold. A blank value keeps nothing. `vault remove <secret> --yes` takes the value from the keychain first, then the entry with every grant made from it; a keychain that refuses leaves the vault as it was. The vault starts empty, and holds the items of its own names alone.

## On a real Mac

The program is pure Go, `CGO_ENABLED=0`, so it reaches Apple's frameworks through the programs macOS ships, run through the one door of `core/engine/system`, and only on a Mac ([ADR-021](../../../docs/decisions/021-the-vault-reaches-the-keychain-and-the-owner-through-the-programs-macos-ships.md) says why); elsewhere every door is absent, and the vault keeps nothing (`vault.no-keychain`) and grants nothing (`vault.no-presence`).

- The keychain is the login keychain of the home the configuration names, `<home>/Library/Keychains/login.keychain-db`, reached by `/usr/bin/security` alone with an empty environment, every item under the service `sh.spwn.next` and named `vault.<name>`. A value is told on the standard input of `security -i`, as the base64 of its bytes, and never in an argument, where any process of the Mac reads it; it is read back once kept. A line `security -i` would split (past 4097 bytes, measured on macOS 26) is refused before anything runs, so a value is about 2,900 bytes at most. What `security` says of a refusal is screened of the value, whole or in pieces, before it reaches an error. A locked keychain keeps and opens nothing, and still lets an item go, as macOS deletes from one.
- The sheet is LocalAuthentication's, with the policy of the device's owner, Touch ID or the account's password, asked by `/usr/bin/osascript -l JavaScript` with the reason as an argument of its own. Only the sheet that recognised the owner accepts; his refusal declines; any other end is no owner here.
- The field a value is typed in and the sign-ins of the services are not written yet: `vault add` is refused with `vault.no-field` and `vault.no-sign-in` on every Mac.

The proofs run on fakes behind the four gateways, `specs/fake`, which pass the keychain's contract suite, `specs/contracttest`; the real keychain passes the same suite with `go test ./core/engine/vault/specs -keychain`, on a keychain file the test makes and deletes, in a throwaway macOS guest only, beside items of the released Spwn's services that stay whole. The run with the owner's own keychain, his finger and the sheet he sees is the acceptance cases, `specs/acceptance/vault/`, each a line of `specs/acceptance/pending.txt`, in the new engine's test account.
