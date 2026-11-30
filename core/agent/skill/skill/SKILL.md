---
name: skill
description: The skills of a project, each a file an agent is given.
---

# skill

The skills of a project, each a file an agent is given.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## skills list

List the skill files of this project (or your own outside one), each with its description.

```sh
spwn-next skills list
```

Usage: `spwn-next skills list [--json]`

When it fails:

- `skill.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the skills folder back as a plain folder of yours, then run it again.
- `skill.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## skills show

Print one skill's file as written.

```sh
spwn-next skills show paper-reading
```

Usage: `spwn-next skills show <skill> [--json]`

- `<skill>`: the skill

When it fails:

- `skill.bad-name` (refused, exit 2): the name is not one a skill takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `skills`. Repair: name it like `paper-reading`.
- `skill.not-found` (not-found, exit 2): this project has no skill of that name: no file of its name that says `kind: skill`. Repair: run `skills list` to read the names.
- `skill.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the skills folder back as a plain folder of yours, then run it again.
- `skill.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## skills create

Create a skill file from the starting text, and print its path. You change it by opening it.

```sh
spwn-next skills create paper-reading
```

Usage: `spwn-next skills create <name> [--json]`

- `<name>`: the new skill's name: lowercase letters, digits and dashes

When it fails:

- `skill.bad-name` (refused, exit 2): the name is not one a skill takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `skills`. Repair: name it like `paper-reading`.
- `skill.exists` (refused, exit 2): something of that name is already in the project's skills, and it is left as it is. Repair: pick another name, or delete that skill first.
- `skill.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the skills folder back as a plain folder of yours, then run it again.
- `skill.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.

## skills delete

Delete a skill's file, for good, after its name is typed.

```sh
spwn-next skills delete paper-reading --confirm paper-reading
```

Usage: `spwn-next skills delete <skill> [--confirm <skill>] [--json]`

- `<skill>`: the skill
- `--confirm`: type `<skill>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `skill.bad-name` (refused, exit 2): the name is not one a skill takes: lowercase letters, digits and dashes, starting with a letter, at most 63, and no verb of `skills`. Repair: name it like `paper-reading`.
- `skill.not-found` (not-found, exit 2): this project has no skill of that name: no file of its name that says `kind: skill`. Repair: run `skills list` to read the names.
- `skill.unsafe` (refused, exit 2): a link, a file of two names or of another owner, or a folder others can write is on the way, and nothing is read or written through it. Repair: put the skills folder back as a plain folder of yours, then run it again.
- `skill.files-failed` (failed, exit 1): the files of the project could not be read or written. Repair: run it again, and report the message above if it fails the same way.
