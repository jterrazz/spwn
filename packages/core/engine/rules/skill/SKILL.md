---
name: rules
description: The rules the owner enables and the local hour for upkeep.
---

# rules

The rules the owner enables and the local hour for upkeep.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## rules list

List the rules, their latest runs and the upkeep hour.

```sh
spwn-next rules list
```

Usage: `spwn-next rules list [--machine <machine>] [--json]`

- `--machine`: a local guest for difference, security or accounts

When it fails:

- `rules.no-machine` (refused, exit 2): this host has no machine of that name with rules of its own. Repair: run `spwn machines list`, then name one that is not This Mac.

## rules enable

Turn on a rule by id.

```sh
spwn-next rules enable difference
```

Usage: `spwn-next rules enable <rule> [--yes] [--json]`

- `<rule>`: the rule id from rules list
- `--yes`: required only for `old-benches` or `images`. Read the warning and ask the person first.

When it fails:

- `rules.unknown` (refused, exit 2): the rule id is unknown. Repair: choose an id from rules list.

## rules disable

Turn off a rule by id.

```sh
spwn-next rules disable difference --yes
```

Usage: `spwn-next rules disable <rule> [--yes] [--json]`

- `<rule>`: the rule id from rules list
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `rules.unknown` (refused, exit 2): the rule id is unknown. Repair: choose an id from rules list.

## upkeep show

Show the default local hour for upkeep.

```sh
spwn-next upkeep show
```

Usage: `spwn-next upkeep show [--json]`

## upkeep set

Set the default local hour for upkeep.

```sh
spwn-next upkeep set --at 03:00
```

Usage: `spwn-next upkeep set [--at <at>] [--json]`

- `--at`: local time as HH:MM

When it fails:

- `upkeep.bad-hour` (refused, exit 2): the hour is outside 00:00 through 23:59. Repair: give --at a local time as HH:MM.
