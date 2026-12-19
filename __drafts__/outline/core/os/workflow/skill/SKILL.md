---
name: workflow
description: What runs with no person asking: a workflow, kept as a file of the project, run by hand while Spwn is open.
---

# workflow

What runs with no person asking: a workflow, kept as a file of the project, run by hand while Spwn is open.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## workflows list

List what this project runs without you: each workflow, its agent, its machine and its trigger, a clock or a watched folder.

```sh
spwn-next workflows list
```

Usage: `spwn-next workflows list [--json]`

When it fails:

- `workflow.unsafe` (refused, exit 2): a file or a folder of the workflows is a link, a second name of a file, another user's, or open to others. Repair: put a plain file of your own at that place, then run it again.
- `workflow.files-failed` (failed, exit 1): the files of the project's workflows could not be read. Repair: check the project's folder, then run it again.

## workflows run

Run a workflow once, now, as its trigger would: its agent is placed on its machine.

```sh
spwn-next workflows run nightly-report
```

Usage: `spwn-next workflows run <workflow> [--plan] [--json]`

- `<workflow>`: the workflow, by its name
- `--plan`: say the steps it would take and the files it would write, and change nothing.

When it fails:

- `workflow.bad-name` (refused, exit 2): a workflow's name is lowercase letters, digits and dashes, starting with a letter, and no verb. Repair: run `workflows list` to read the names.
- `workflow.not-found` (not-found, exit 2): the project has no workflow of that name: no file `workflows/<name>.yaml` that says `kind: workflow`. Repair: run `workflows list` to read the names.
- `workflow.bad-trigger` (refused, exit 2): the workflow says no one trigger: a clock or a folder of the project it watches, never both, and a watched folder never climbs out of the project. Repair: write `on: {clock: <cron>}` or `on: {watch: <folder of the project>}` in the workflow's file.
- `workflow.no-agent` (refused, exit 2): the workflow names no agent of the project. Repair: run `agents list` to read the names, then write one as the workflow's `agent`.
- `workflow.not-placed` (refused, exit 2): the workflow's agent could not be placed on its machine: the machine is not there, not running, or the fleet does not read. Repair: run `machines list`, start the workflow's machine, then run the workflow again.
- `workflow.unsafe` (refused, exit 2): a file or a folder of the workflows is a link, a second name of a file, another user's, or open to others. Repair: put a plain file of your own at that place, then run it again.
- `workflow.files-failed` (failed, exit 1): the files of the project's workflows could not be read. Repair: check the project's folder, then run it again.
