# device

Who holds a key this Mac paired with: the book, its seal, pairing and forgetting.

## Owns

- The book of the devices this Mac let in, a phone and another Mac alike, kept in the memory as one document of the store `device.book`. Each entry keeps the fingerprint of the key its device holds, never the key, so nothing the program prints or remembers hands a key back.
- The seal of each entry, the signature of this Mac's device key, and the head of the book, its generation and its digest, kept apart in the login keychain.
- The pairing of one device and the forgetting of one, and the door: the question every far call is asked.
- What the link asks of the key: this Mac's signature of a hello, made by its device key alone, and whether a device's key signed one, which only an `ecdsa-sha2-nistp256` key read whole can, of the SHA-256 of that message; and a trusted device by the name this Mac gave it.
- It is composed by `engine`, which hands it the memory and puts behind its door the calls the link answers from afar. Another Mac is a device like the phone: the pairing is what every far call stands on, so it is a brick of the engine and never an extension.

## Never

- A key printed, kept or compared whole: a key is read, its fingerprint taken, and the key dropped.
- A device let in with no owner at this Mac: the owner is asked at every pairing.
- A call of the book answered from afar: no `devices` call is marked `Far`, so the door refuses each to every device, and no channel opens it.
- A finding about a device written where a device can reach it: the device it is about can never clear it.

## Pairing

A device is paired by its public key line, typed at this Mac: `spwn devices pair <name> --key '<public key line>' [--channels <list>]`. A key is `ecdsa-sha2-nistp256` (an enclave's) or `ssh-ed25519`, read whole, and refused without a word of it repeated. A channel is a family of the program's calls a device may reach, never `devices`; none named is every one. The owner is asked at this Mac, the sheet naming the device and its key's fingerprint, and the entry is sealed only once he accepts. There is no code to type on the other device: no new protocol comes before the phone. A Mac's own key line is what `spwn devices key` prints there (`devices.key`): the public line of its device key and its fingerprint, never the private half, which the enclave never lets out; it is the line the other Mac's Add a Mac asks.

## Trust

- A book is trusted only when the keychain answers the head this Mac wrote for it. A book edited or damaged, or one written back from before while the engine was closed, is anchored by no head: it is listed as changed, every entry under `broken`, and the next pairing starts it again from nothing.
- The head is written before the book, so a write cut short leaves a book trusted nowhere, never one no head vouches for. A locked keychain is an error, never no head: the book is listed as not checked, and pairing and forgetting are refused.
- The generation stops at 2^53: at the last, it stays, and the digest alone tells two books apart; a head past it is one Spwn never wrote.
- An entry whose seal is not this Mac's signature is trusted nowhere, and gives way when its device is paired again.
- A forgotten device reaches nothing from the write on; a copy of the book from before the forgetting is anchored by no head.
- The engine keeps, for the life of its process, the highest generation of a book it found anchored or wrote whole. A head or a book below it was put back, alone or together, and every call of the book is refused as `device.rolled-back`, every far call as `device.unpaired`. A restart forgets it: from then on the keychain is the one anchor, so a book and its head put back together while the engine is closed are believed.

## The door

Every call a far device reaches is put behind the door, which asks the book at each invocation, never once for a link. A call asked with no key, or with a key no trusted entry holds, is refused as `device.unpaired` before its handler runs, and a device not paired for the call's channel as `device.channel-off`. A call is local unless its declaration is marked `Far`: one not marked, every `devices` call among them, is refused to every device the book admits as `device.here-only`, whatever it was paired for, and so is a far call whose declaration says its input names a path of the Mac that answers (`Here`) when it does, and a channel is a family of the calls marked, so `--channels devices` names none, and the hello announces none of them. The fingerprints are compared in constant time. The handler that runs knows the device by the name this Mac gave it, never by one it says of itself.

## On a real Mac

The Go build reaches no Secure Enclave, no login keychain and no sheet to ask the owner: it is pure Go, `CGO_ENABLED=0`, and those three doors are Apple's frameworks. So it holds no device key, and pairs nothing (`device.no-key`).

The TypeScript engine is handed the three by its root, through `native/door`, and this brick imports none of it: the adapters are the engine's, `core/engine/engine/internal/infrastructure/devices/`.

- The device key is a P-256 key of this Mac's Secure Enclave. The enclave's wrapping of it is kept in `device.key`, a file of the folder of state made at 0600, after the SHA-256 of its public point. A wrapping altered, cut short, made by another Mac's enclave, or of another key than the one the file names is no key (`device.no-key`), and no key is made in its place: a key is made only when no file stands.
- The owner is asked by a LocalAuthentication sheet, Touch ID or the account's password, a new one at each pairing.
- The head of the book is the item `device.head` of the login keychain.
- On Linux, and on a Mac with no enclave, the door answers that it has none: no device key, nothing kept, nothing paired.

Until the program is signed with a Developer ID, what a program running as the owner can do to the device key and the sheet is written with the program's other limits, in [Known security limits](../../../README.md#known-security-limits).

The Go's proofs run on fakes behind the three gateways, `__legacy__/go/core/engine/device/specs/fake`, and the keychain's head passes `__legacy__/go/core/engine/device/specs/gatewaytest`; the real adapters are acceptance cases, `specs/acceptance/device/`, each a line of `specs/acceptance/pending.txt`, run by hand on a real Mac.

## Linking a Mac over SSH

The local-only act `devices link mini` uses the owner’s `device-target: studio.local` preference. A tailnet DNS name works too. Open Spwn on the destination and establish ordinary noninteractive SSH access first. Only the exact destination named now can be tried. Removing the preference closes outbound access even to remembered targets. The engine never writes this preference or starts a listener for it.

After a successful probe, `device.addresses` keeps the local label and SSH target. They appear in `devices list` under `linked`. `devices reach mini` tries once and saves nothing. `devices forget mini --confirm mini` removes the route. SSH authorization stays with the owner. Set up each direction independently.

Routes never admit a key to the sealed book. Every name in the book stays reserved even when the keychain head is unreadable. If a route and a book entry already share a name, forgetting it returns `device.ambiguous` and keeps both records. The existing public-key pairing, presence sheet and channel rules still govern admission to the book.
