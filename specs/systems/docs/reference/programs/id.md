# id

`id -u`, on both systems: the number of the machine's user. A state that names none is unproven. It reads nothing of a machine.

Runs on macos.

## Claims

- `id -u`: unattested on macos

## Cases

### user

the number of the Mac's first user

Case file: `programs/id/cases/user.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `id -u`, which answers exit 0.

Standard output:

```text
501
```

Status:

- macos: pending, no real run attested it
