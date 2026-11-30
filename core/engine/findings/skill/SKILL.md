---
name: findings
description: What needs the owner: ranked, counted per scope, and cleared only from this Mac.
---

# findings

What needs the owner: ranked, counted per scope, and cleared only from this Mac.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## needs list

List what needs the owner on every machine that is there, or on the one --on names, ranked, and counted per machine; a need cleared at this Mac is listed with --all alone.

```sh
spwn-next needs list --on dev
```

Usage: `spwn-next needs list [--on <machine>] [--all] [--json]`

- `--on`: the machine whose needs are listed, a machine of this Mac or <mac>/<machine>; every machine when it is left out
- `--all`: list the needs cleared at this Mac too

When it fails:

- `findings.no-machine` (not-found, exit 2): neither this Mac nor a Mac that reports here has a machine of that name. Repair: run `machines list` to read the names, or `devices list` for the Macs.
- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `machines list` to read why, then list what needs you again.

## needs show

Show one thing that needs the owner: where it was read, what it says and how it is fixed.

```sh
spwn-next needs show 3f2a9c1e
```

Usage: `spwn-next needs show <id> [--on <machine>] [--json]`

- `--on`: the machine the need is about, a machine of this Mac or <mac>/<machine>; any machine when it is left out
- `<id>`: the need, by the id needs list gives it

When it fails:

- `findings.no-machine` (not-found, exit 2): neither this Mac nor a Mac that reports here has a machine of that name. Repair: run `machines list` to read the names, or `devices list` for the Macs.
- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `machines list` to read why, then list what needs you again.
- `findings.no-need` (not-found, exit 2): nothing needs the owner under that id now. Repair: run `needs list` to read the ids of what needs you.

## needs fix

Fix one thing that needs the owner on this Mac, by the call it carries; a need read on another Mac is refused.

```sh
spwn-next needs fix 3f2a9c1e
```

Usage: `spwn-next needs fix <id> [--on <machine>] [--plan] [--json]`

- `--on`: the machine the need is about, a machine of this Mac or <mac>/<machine>; any machine when it is left out
- `<id>`: the need, by the id needs list gives it
- `--plan`: say the steps it would take and the files it would write, and change nothing.

When it fails:

- `findings.no-machine` (not-found, exit 2): neither this Mac nor a Mac that reports here has a machine of that name. Repair: run `machines list` to read the names, or `devices list` for the Macs.
- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `machines list` to read why, then list what needs you again.
- `findings.no-need` (not-found, exit 2): nothing needs the owner under that id now. Repair: run `needs list` to read the ids of what needs you.
- `findings.far` (refused, exit 2): the need was read on another Mac, and nothing of it runs on this one. Repair: fix it on the Mac the need names as `from`.
- `findings.by-hand` (refused, exit 2): the need has no call that fixes it: its repair is said in words. Repair: do what the need's repair says, then list what needs you again.

## needs clear

Clear one thing that needs the owner from the list, at this Mac alone, until it says something else.

```sh
spwn-next needs clear 3f2a9c1e
```

Usage: `spwn-next needs clear <id> [--plan] [--json]`

- `<id>`: the need, by the id needs list gives it
- `--plan`: say the steps it would take and the files it would write, and change nothing.

When it fails:

- `findings.fleet-unread` (failed, exit 1): the machines could not be listed, so what they need could not be read. Repair: run `machines list` to read why, then list what needs you again.
- `findings.no-need` (not-found, exit 2): nothing needs the owner under that id now. Repair: run `needs list` to read the ids of what needs you.
