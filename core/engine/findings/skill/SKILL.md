---
name: findings
description: What needs the owner: ranked, counted per scope, and cleared only from this Mac.
---

# findings

What needs the owner: ranked, counted per scope, and cleared only from this Mac.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## needs list

List what needs the owner on every machine that is there, ranked, and counted per machine; a need cleared at this Mac is listed with --all alone.

```sh
spwn-next needs list
```

Usage: `spwn-next needs list [--all] [--json]`

- `--all`: list the needs cleared at this Mac too

When it fails:

- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `spwn machines list` to read why, then list what needs you again.

## needs show

Show one thing that needs the owner: where it was read, what it says and how it is fixed.

```sh
spwn-next needs show 3f2a9c1e
```

Usage: `spwn-next needs show <id> [--json]`

- `<id>`: the need, by the id needs list gives it

When it fails:

- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `spwn machines list` to read why, then list what needs you again.
- `findings.no-need` (not-found, exit 2): nothing needs the owner under that id now. Repair: run `spwn needs list` to read the ids of what needs you.
- `findings.ambiguous` (refused, exit 2): two needs hold that id, so it names neither of them. Repair: run `spwn needs list` and clear or fix what you mean on the Mac and the machine it names.

## needs fix

Fix one thing that needs the owner on this Mac, by the call it carries; a need read on another Mac is refused.

```sh
spwn-next needs fix 3f2a9c1e
```

Usage: `spwn-next needs fix <id> [--plan] [--json]`

- `<id>`: the need, by the id needs list gives it
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `spwn machines list` to read why, then list what needs you again.
- `findings.no-need` (not-found, exit 2): nothing needs the owner under that id now. Repair: run `spwn needs list` to read the ids of what needs you.
- `findings.ambiguous` (refused, exit 2): two needs hold that id, so it names neither of them. Repair: run `spwn needs list` and clear or fix what you mean on the Mac and the machine it names.
- `findings.far` (refused, exit 2): the need was read on another Mac, and nothing of it runs on this one. Repair: fix it on the Mac the need names as `from`.
- `findings.by-hand` (refused, exit 2): the need has no call that fixes it: its repair is said in words. Repair: follow the suggested check and run `spwn needs list` again. If the warning persists, inspect the reported problem directly on the machine.

## needs clear

Clear one thing that needs the owner from the list, at this Mac alone, until it says something else.

```sh
spwn-next needs clear 3f2a9c1e
```

Usage: `spwn-next needs clear <id> [--plan] [--json]`

- `<id>`: the need, by the id needs list gives it
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `spwn machines list` to read why, then list what needs you again.
- `findings.no-need` (not-found, exit 2): nothing needs the owner under that id now. Repair: run `spwn needs list` to read the ids of what needs you.
- `findings.ambiguous` (refused, exit 2): two needs hold that id, so it names neither of them. Repair: run `spwn needs list` and clear or fix what you mean on the Mac and the machine it names.
