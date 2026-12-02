# launchctl

`launchctl`, on the Mac alone, for its user's jobs: `list`, and `bootout gui/<number>/<label>`; a domain of another user is unproven. It reads the jobs it holds.

Runs on macos.

## Claims

- `launchctl list`: unattested on macos
- `launchctl bootout <target>`: unattested on macos

## Cases

### bootout-of-none

a job the user's domain does not hold is no process to boot out, and the run exits 3

Case file: `programs/launchctl/cases/bootout-of-none.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `launchctl bootout gui/501/sh.spwn.proof.none`, which answers exit 3.

Standard error:

```text
Boot-out failed: 3: No such process
```

Status:

- macos: pending, no real run attested it

### list-of-none

a user whose domain holds no job lists the titles alone

Case file: `programs/launchctl/cases/list-of-none.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `launchctl list`, which answers exit 0.

Standard output:

```text
PID	Status	Label
```

Status:

- macos: pending, no real run attested it
