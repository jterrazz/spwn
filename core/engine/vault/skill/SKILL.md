---
name: vault
description: The secrets this Mac keeps, and the grant of a name to a machine, never of a value.
---

# vault

The secrets this Mac keeps, and the grant of a name to a machine, never of a value.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## vault list

List the secrets this Mac keeps, by name and kind, and the machines you approved for each; never a value. An approval is a record: no build of Spwn hands the value to a machine yet.

```sh
spwn-next vault list
```

Usage: `spwn-next vault list [--json]`

When it fails:

- `vault.far` (refused, exit 2): the vault of this Mac answers this Mac alone, and was asked from another device. Repair: ask it at this Mac.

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

Remove a secret from the vault, with every grant made from it.

```sh
spwn-next vault remove deploy-token --yes
```

Usage: `spwn-next vault remove <secret> [--plan] [--yes] [--json]`

- `<secret>`: the name of a secret, as vault list says it
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `vault.far` (refused, exit 2): the vault of this Mac answers this Mac alone, and was asked from another device. Repair: ask it at this Mac.
- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `keychain.locked` (failed, exit 1): this Mac's keychain is locked, so Spwn asked it nothing more and nothing changed. Repair: unlock it in Keychain Access, then run again.
- `keychain.untrusted` (failed, exit 1): this build of Spwn is not signed as the one that kept the item, so the keychain refused it the item, which did not change. Repair: remove the item in Keychain Access, then run again.
- `vault.no-keychain` (failed, exit 1): the vault operation failed and may be incomplete, check the affected name. Repair: run `spwn vault list` to see what the vault holds, then run again. If it is refused again, check in Keychain Access that your login keychain opens.

## vault grant

Record your approval for one of this Mac's machines to use a secret, until revoked; you are asked at this Mac every time, and no build of Spwn hands the value to a machine yet.

```sh
spwn-next vault grant deploy-token --to build
```

Usage: `spwn-next vault grant <secret> [--to <to>] [--plan] [--json]`

- `<secret>`: the name of a secret, as vault list says it
- `--to`: the machine of this Mac you approve; no build of Spwn hands the value to a machine yet
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `vault.far` (refused, exit 2): the vault of this Mac answers this Mac alone, and was asked from another device. Repair: ask it at this Mac.
- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `vault.unknown-machine` (not-found, exit 2): this Mac runs no machine of that name, and only a machine of this Mac can be approved for its secrets. Repair: run `spwn machines list` to read the name of each machine of this Mac.
- `vault.bench-denied` (refused, exit 2): the rule for benches keeps this machine from every secret, so nothing was recorded. Repair: choose a kept machine for this account.
- `vault.already-granted` (refused, exit 2): your approval of that machine for that secret is already recorded; no build of Spwn hands the value to a machine yet. Repair: nothing to do: run `spwn vault list` to read every grant.
- `keychain.locked` (failed, exit 1): this Mac's keychain is locked, so Spwn asked it nothing more and nothing changed. Repair: unlock it in Keychain Access, then run again.
- `keychain.untrusted` (failed, exit 1): this build of Spwn is not signed as the one that kept the item, so the keychain refused it the item, which did not change. Repair: remove the item in Keychain Access, then run again.
- `vault.no-keychain` (failed, exit 1): the vault operation failed and may be incomplete, check the affected name. Repair: run `spwn vault list` to see what the vault holds, then run again. If it is refused again, check in Keychain Access that your login keychain opens.
- `vault.presence-refused` (refused, exit 2): you declined at this Mac, so no approval was recorded. Repair: grant it again and accept at this Mac.
- `vault.no-presence` (failed, exit 1): this Mac could not ask you to accept, so no approval was recorded. Repair: grant it again at this Mac, where it can ask you.

## vault revoke

Take back your approval for a machine to use a secret; the secret stays in the vault.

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
- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `vault.not-granted` (refused, exit 2): no approval of that machine for that secret is recorded. Repair: approve it with `spwn vault grant <secret> --to <machine>`, asked at this Mac.
