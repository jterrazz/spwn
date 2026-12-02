# df

`df -Pk` of a folder a disk is mounted on, in the portable form: its head, then one line of the disk in kibibytes, its size, what is used, what is left and the share used rounded up, as the state reports it: `/`, the disk the root folder is on, and `/System/Volumes/Data`, the volume a Mac keeps its data on. A state that reports no such disk is unproven. It reads nothing of a machine.

Runs on ubuntu-24.04 and macos.

## Claims

- `df -Pk /`: unattested on ubuntu-24.04, unattested on macos
- `df -Pk /System/Volumes/Data`: run by no case on ubuntu-24.04, unattested on macos

## Cases

### data-on-darwin

the volume a Mac keeps its data on, in kibibytes, the share used rounded up

Case file: `programs/df/cases/data-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.

Run 1: `df -Pk /System/Volumes/Data`, which answers exit 0.

Standard output:

```text
Filesystem     1024-blocks      Used Available Capacity Mounted on
/dev/disk3s5      30298176  12582912  17715264      42% /System/Volumes/Data
```

Status:

- macos: pending, no real run attested it

### root

the disk the root folder is on, in kibibytes, the share used rounded up

Case file: `programs/df/cases/root.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `df -Pk /`, which answers exit 0.

Standard output:

```text
Filesystem     1024-blocks      Used Available Capacity Mounted on
/dev/root         30298176   4862140  25436036      17% /
```

Status:

- ubuntu-24.04: pending, no real run attested it
- macos: pending, no real run attested it
