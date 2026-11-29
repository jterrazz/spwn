---
name: machinefile
description: The file that declares a machine, read key by key, planned and applied.
---

# machinefile

The file that declares a machine, read key by key, planned and applied.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## machinefile plan

Say what would bring a machine to what its file declares, and change nothing.

```sh
spwn-next machinefile plan dev
```

Usage: `spwn-next machinefile plan <machine> [--file <file>] [--json]`

- `<machine>`: the machine
- `--file`: the file to read; Machinefile when absent

When it fails:

- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another with --file.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `engine extensions` to read the keys this build holds, then remove the key or use a build that holds its owner.
- `machinefile.key-refused` (refused, exit 2): the owner of the key did not accept what the file declares under it. Repair: write under the key the document its owner reads.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machine list` shows it running, then run it again.

## machinefile apply

Run the plan of a file on a machine, step by step, and stop at the first that fails.

```sh
spwn-next machinefile apply dev --yes
```

Usage: `spwn-next machinefile apply <machine> [--file <file>] [--yes] [--json]`

- `<machine>`: the machine
- `--file`: the file to read; Machinefile when absent
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `machinefile.no-file` (not-found, exit 2): the project holds no file of that name. Repair: write the file, or name another with --file.
- `machinefile.bad-file` (refused, exit 2): the file is not a document of keys. Repair: write it as YAML, one top-level key per thing the machine should have.
- `machinefile.unknown-key` (refused, exit 2): nothing in this build owns that key, so the whole file is refused and nothing was planned. Repair: run `engine extensions` to read the keys this build holds, then remove the key or use a build that holds its owner.
- `machinefile.key-refused` (refused, exit 2): the owner of the key did not accept what the file declares under it. Repair: write under the key the document its owner reads.
- `machinefile.step-failed` (failed, exit 1): a step did not succeed on the machine; the steps after it were not run. Repair: read what the step answered, repair it on the machine, then plan again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machine list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machine list` shows it running, then run it again.
