---
name: team
description: The teams of a project, each a file, and the agents that belong to each.
---

# team

The teams of a project, each a file, and the agents that belong to each.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## teams list

List the teams of this project, with the agents of the project that belong to each.

```sh
spwn-next teams list
```

Usage: `spwn-next teams list [--json]`

When it fails:

- `team.unsafe` (refused, exit 2): a link, a file of two names or of another owner is on the way, and nothing is read through it. Repair: put the teams folder back as a plain folder of yours, then run it again.
- `team.files-failed` (failed, exit 1): the files of the project could not be read, or a team's file is no team's. Repair: run it again, and report the message above if it fails the same way.

## teams show

Show one team: its name, its description, its colour, its agents. A team is a file; no command writes it.

```sh
spwn-next teams show core
```

Usage: `spwn-next teams show <team> [--json]`

- `<team>`: the team

When it fails:

- `team.bad-name` (refused, exit 2): the name is not one a team takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `teams`. Repair: name it like `core`.
- `team.not-found` (not-found, exit 2): this project has no team of that name. Repair: run `teams list` to read the names.
- `team.unsafe` (refused, exit 2): a link, a file of two names or of another owner is on the way, and nothing is read through it. Repair: put the teams folder back as a plain folder of yours, then run it again.
- `team.files-failed` (failed, exit 1): the files of the project could not be read, or a team's file is no team's. Repair: run it again, and report the message above if it fails the same way.
