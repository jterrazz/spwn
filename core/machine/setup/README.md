# setup

The first run on a machine, which names it and prepares the folders the program keeps its files in.

## Owns

- [First-run inputs](contract/setup.ts) and the [order of work](internal/application/setup.ts).
- Validation of the name of this Mac and preparation of the program's data folders.

## Never

- Creates folders before judging the name.
- Lets the local title take a guest's current name or id.

## How can I inspect the first run?

`spwn init --name macbook --plan` shows the work without carrying it out.
A later run may use the saved name. With no name to use, the engine refuses.
If you omitted `--name` at an interactive terminal, the [CLI](../../../app/cli/application/command/local.ts)
can ask once and retry. In a script pass the name explicitly.
[Setup specs](specs/init/runs/) cover both the plan and the run.
