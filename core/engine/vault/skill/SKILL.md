---
name: vault
description: The secrets this Mac keeps, and the grant of a name to a machine, never of a value.
---

# vault

The secrets this Mac keeps, and the grant of a name to a machine, never of a value.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## vault list

List the secrets this Mac keeps, by name and kind, and the machines each is granted to; never a value.

```sh
spwn-next vault list
```

Usage: `spwn-next vault list [--json]`

## vault add

Keep a secret in this Mac's vault: its value is typed in a field this Mac shows, or taken from its own sign-in.

```sh
spwn-next vault add deploy-token --kind token
```

Usage: `spwn-next vault add <name> [--kind <kind>] [--from-sign-in <from-sign-in>] [--plan] [--json]`

- `<name>`: the name you give the secret
- `--kind`: what it is: password, token or key; token when none
- `--from-sign-in`: take this Mac's own sign-in to that service, and ask nothing
- `--plan`: say the steps it would take and the files it would write, and change nothing.

When it fails:

- `vault.bad-name` (refused, exit 2): a secret is named with small letters, digits and dashes, a letter first, 63 at most. Repair: name the secret again, as `deploy-token`.
- `vault.bad-kind` (refused, exit 2): a secret is a password, a token or a key. Repair: say --kind password, --kind token or --kind key, or leave it out for a token.
- `vault.duplicate` (refused, exit 2): the vault already keeps a secret of that name. Repair: remove the secret of that name first, or keep this one under another name.
- `vault.blank` (refused, exit 2): nothing was typed, so nothing was kept. Repair: add it again and type its value in the field this Mac shows.
- `vault.no-field` (failed, exit 1): this Mac could not show the field a value is typed in, so nothing was kept. Repair: add it from a build of Spwn that shows the field at this Mac.
- `vault.no-sign-in` (failed, exit 1): this Mac holds no sign-in to that service that Spwn can read, so nothing was kept. Repair: sign this Mac in to the service, or add the secret by typing it.
- `vault.no-keychain` (failed, exit 1): the vault operation failed and may be incomplete, check the affected name. Repair: use a build that can access the unlocked keychain and review `spwn vault list` before retrying.

## vault remove

Remove a secret from the vault, with every grant made from it.

```sh
spwn-next vault remove deploy-token --yes
```

Usage: `spwn-next vault remove <secret> [--plan] [--yes] [--json]`

- `<secret>`: the name of a secret, as vault list says it
- `--plan`: say the steps it would take and the files it would write, and change nothing.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `vault.no-keychain` (failed, exit 1): the vault operation failed and may be incomplete, check the affected name. Repair: use a build that can access the unlocked keychain and review `spwn vault list` before retrying.

## vault grant

Give one of this Mac's machines the use of a secret, until revoked; you are asked at this Mac every time.

```sh
spwn-next vault grant deploy-token --to build
```

Usage: `spwn-next vault grant <secret> [--to <to>] [--plan] [--json]`

- `<secret>`: the name of a secret, as vault list says it
- `--to`: a machine of this Mac, which receives it
- `--plan`: say the steps it would take and the files it would write, and change nothing.

When it fails:

- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `vault.unknown-machine` (not-found, exit 2): this Mac runs no machine of that name, and a secret of this Mac goes to its own machines alone. Repair: run `spwn machines list` to read the name of each machine of this Mac.
- `vault.bench-denied` (refused, exit 2): the rule for benches prevents this grant or delivery. Repair: choose a kept machine for this account.
- `vault.already-granted` (refused, exit 2): the machine already has the use of that secret. Repair: nothing to do: run `spwn vault list` to read every grant.
- `vault.no-keychain` (failed, exit 1): the vault operation failed and may be incomplete, check the affected name. Repair: use a build that can access the unlocked keychain and review `spwn vault list` before retrying.
- `vault.presence-refused` (refused, exit 2): you declined at this Mac, so the machine was not given the secret. Repair: grant it again and accept at this Mac.
- `vault.no-presence` (failed, exit 1): this Mac could not ask you to accept, so the machine was not given the secret. Repair: grant it again at this Mac, where it can ask you.

## vault revoke

End a machine's use of a secret; the secret stays in the vault.

```sh
spwn-next vault revoke deploy-token --from build --yes
```

Usage: `spwn-next vault revoke <secret> [--from <from>] [--plan] [--yes] [--json]`

- `<secret>`: the name of a secret, as vault list says it
- `--from`: the machine of this Mac that loses it
- `--plan`: say the steps it would take and the files it would write, and change nothing.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `vault.unknown` (not-found, exit 2): the vault keeps no secret of that name. Repair: run `spwn vault list` to read the name of each secret.
- `vault.not-granted` (refused, exit 2): the machine was not given the use of that secret, so nothing reaches it. Repair: give it with `spwn vault grant <secret> --to <machine>`, asked at this Mac.
