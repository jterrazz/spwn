# nproc

`nproc`, the count of processors the state reports. A state that reports none is refused. It reads nothing of a machine.

Runs on ubuntu-24.04.

## Scenarios

- `nproc`: attested on ubuntu-24.04

## Cases

### processors

the count of the processors of a fresh machine

Case file: `programs/nproc/cases/processors.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `nproc`, which answers exit 0.

Standard output:

```text
2
```

Status:

- ubuntu-24.04: attested by runner `dfbf8c51` on Ubuntu 24.04.5 LTS, at 2026-12-21T21:53:15Z
