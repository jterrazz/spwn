---
name: vault
description: The secrets this Mac keeps, and the grant of a name to a machine, never of a value.
---

# vault

The secrets this Mac keeps, and the grant of a name to a machine, never of a value.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## vault list

List the secrets this Mac keeps, by name and kind, the machines you approved for each, the file they read it in and whether each holds it now; never a value.

```sh
spwn-next vault list
```

Usage: `spwn-next vault list [--json]`

When it fails:

- `vault.far` (refused, exit 2): the vault of this Mac answers this Mac alone, and was asked from another device. Repair: ask it at this Mac.
- `vault.book-unread` (failed, exit 1): the book of the vault, which names each secret and the machines it is granted to, cannot be read, so nothing was listed, given or changed. Repair: `spwn memory dump --store vault.book` prints the names it holds, never a value. Then `spwn memory reset --record vault.book/book` sets it aside alone: the values stay in the keychain, so remove each name with `spwn vault remove <name> --yes` and add it again.

## vault add

Keep a secret in this Mac's vault: its value is typed in a field this Mac shows.

```sh
spwn-next vault add deploy-token --kind token
```

Usage: `spwn-next vault add <name> [--kind <kind>] [--plan] [--json]`

- `<name>`: the name you give the secret
- `--kind`: what it is: password, token or key; token when none
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `vault.far` (refused, exit 2): the vault of this Mac answers this Mac alone, and was asked from another device. Repair: ask it at this Mac.
- `vault.book-unread` (failed, exit 1): the book of the vault, which names each secret and the machines it is granted to, cannot be read, so nothing was listed, given or changed. Repair: `spwn memory dump --store vault.book` prints the names it holds, never a value. Then `spwn memory reset --record vault.book/book` sets it aside alone: the values stay in the keychain, so remove each name with `spwn vault remove <name> --yes` and add it again.
- `vault.bad-name` (refused, exit 2): a secret is named with small letters, digits and dashes, a letter first, 63 at most. Repair: name the secret again, as `deploy-token`.
- `vault.bad-kind` (refused, exit 2): a secret is a password, a token or a key. Repair: say --kind password, --kind token or --kind key, or leave it out for a token.
- `vault.duplicate` (refused, exit 2): the vault already keeps a secret of that name. Repair: remove the secret of that name first, or keep this one under another name.
- `vault.appeared` (refused, exit 2): an item of that name appeared in the keychain while you typed, so it was left as it is and your value was not kept. Repair: read that item in Keychain Access, then add the secret under another name, or remove this name with `spwn vault remove <name> --yes` first.
- `vault.blank` (refused, exit 2): nothing was typed, so nothing was kept. Repair: add it again and type its value in the field this Mac shows.
- `vault.no-field` (failed, exit 1): the field a value is typed in closed, or this Mac could not show it, so nothing was kept. Repair: add it again at this Mac, or from a build of Spwn that shows the field.
- `vault.no-sign-in` (failed, exit 1): no build of Spwn reads a sign-in yet, so nothing was kept. Repair: add the secret by typing it.
- `keychain.locked` (failed, exit 1): this Mac's keychain is locked, so Spwn asked it nothing more and nothing changed. Repair: unlock it in Keychain Access, then run again.
- `keychain.untrusted` (failed, exit 1): this build of Spwn is not signed as the one that kept the item, so the keychain refused it the item, which did not change. Repair: remove the item in Keychain Access, then run again.
- `vault.no-keychain` (failed, exit 1): the vault operation failed and may be incomplete, check the affected name. Repair: run `spwn vault list` to see what the vault holds, then run again. If it is refused again, check in Keychain Access that your login keychain opens.

## vault remove

Remove a secret from the vault, with every grant made from it and the copies its machines hold.

```sh
spwn-next vault remove deploy-token --yes
```

Usage: `spwn-next vault remove <secret> [--plan] [--yes] [--json]`

- `<secret>`: the name of a secret, as vault list says it
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `vault.far` (refused, exit 2): the vault of this Mac answers this Mac alone, and was asked from another device. Repair: ask it at this Mac.
- `vault.book-unread` (failed, exit 1): the book of the vault, which names each secret and the machines it is granted to, cannot be read, so nothing was listed, given or changed. Repair: `spwn memory dump --store vault.book` prints the names it holds, never a value. Then `spwn memory reset --record vault.book/book` sets it aside alone: the values stay in the keychain, so remove each name with `spwn vault remove <name> --yes` and add it again.
- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `keychain.locked` (failed, exit 1): this Mac's keychain is locked, so Spwn asked it nothing more and nothing changed. Repair: unlock it in Keychain Access, then run again.
- `keychain.untrusted` (failed, exit 1): this build of Spwn is not signed as the one that kept the item, so the keychain refused it the item, which did not change. Repair: remove the item in Keychain Access, then run again.
- `vault.no-keychain` (failed, exit 1): the vault operation failed and may be incomplete, check the affected name. Repair: run `spwn vault list` to see what the vault holds, then run again. If it is refused again, check in Keychain Access that your login keychain opens.

## vault grant

Approve one of this Mac's Linux machines for a secret; you are asked at this Mac every time. The machine holds the value in its memory, now and each time Spwn starts it, until you revoke it.

```sh
spwn-next vault grant deploy-token --to build
```

Usage: `spwn-next vault grant <secret> [--to <to>] [--plan] [--json]`

- `<secret>`: the name of a secret, as vault list says it
- `--to`: the Linux machine of this Mac that is handed the value
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `vault.far` (refused, exit 2): the vault of this Mac answers this Mac alone, and was asked from another device. Repair: ask it at this Mac.
- `vault.book-unread` (failed, exit 1): the book of the vault, which names each secret and the machines it is granted to, cannot be read, so nothing was listed, given or changed. Repair: `spwn memory dump --store vault.book` prints the names it holds, never a value. Then `spwn memory reset --record vault.book/book` sets it aside alone: the values stay in the keychain, so remove each name with `spwn vault remove <name> --yes` and add it again.
- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `vault.unknown-machine` (not-found, exit 2): this Mac runs no machine of that name, and only a machine of this Mac can be approved for its secrets. Repair: run `spwn machines list` to read the name of each machine of this Mac.
- `vault.bench-denied` (refused, exit 2): the rule for benches keeps this machine from every secret, so nothing was recorded. Repair: choose a kept machine for this account.
- `vault.unproved-machine` (refused, exit 2): Spwn cannot prove that it made this machine, so it hands it no secret. Repair: read `spwn machines show <machine> --json`, whose `proof` says what is known of it, or make a new machine and approve that one.
- `vault.unfit-machine` (refused, exit 2): a secret is kept in the memory of a machine alone, and this one cannot hold it there. Repair: choose a Linux machine with its swap off, then approve it.
- `vault.unreached-machine` (failed, exit 1): the machine runs and did not do what the vault asked of it. Repair: restart the machine with `spwn machines restart <machine>`, then run again.
- `vault.already-granted` (refused, exit 2): your approval of that machine for that secret is already recorded: it is handed the value each time Spwn starts it. Repair: restart the machine with `spwn machines restart <machine>` if `spwn vault list` says it does not hold the value.
- `keychain.locked` (failed, exit 1): this Mac's keychain is locked, so Spwn asked it nothing more and nothing changed. Repair: unlock it in Keychain Access, then run again.
- `keychain.untrusted` (failed, exit 1): this build of Spwn is not signed as the one that kept the item, so the keychain refused it the item, which did not change. Repair: remove the item in Keychain Access, then run again.
- `vault.no-keychain` (failed, exit 1): the vault operation failed and may be incomplete, check the affected name. Repair: run `spwn vault list` to see what the vault holds, then run again. If it is refused again, check in Keychain Access that your login keychain opens.
- `vault.presence-refused` (refused, exit 2): you declined at this Mac, so no approval was recorded. Repair: grant it again and accept at this Mac.
- `vault.no-presence` (failed, exit 1): this Mac could not ask you to accept, so no approval was recorded. Repair: grant it again at this Mac, where it can ask you.

## vault revoke

Take back your approval for a machine to use a secret, and the copy it holds; the secret stays in the vault.

```sh
spwn-next vault revoke deploy-token --from build --yes
```

Usage: `spwn-next vault revoke <secret> [--from <from>] [--plan] [--yes] [--json]`

- `<secret>`: the name of a secret, as vault list says it
- `--from`: the machine of this Mac your approval names
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `vault.far` (refused, exit 2): the vault of this Mac answers this Mac alone, and was asked from another device. Repair: ask it at this Mac.
- `vault.book-unread` (failed, exit 1): the book of the vault, which names each secret and the machines it is granted to, cannot be read, so nothing was listed, given or changed. Repair: `spwn memory dump --store vault.book` prints the names it holds, never a value. Then `spwn memory reset --record vault.book/book` sets it aside alone: the values stay in the keychain, so remove each name with `spwn vault remove <name> --yes` and add it again.
- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `vault.not-granted` (refused, exit 2): no approval of that machine for that secret is recorded. Repair: approve it with `spwn vault grant <secret> --to <machine>`, asked at this Mac.
