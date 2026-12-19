# uname

`uname -s`, the name of the kernel the state reports, as each kernel says it: `Linux`, `Darwin`. A state that reports none is refused. It reads nothing of a machine.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `uname -s`: attested on ubuntu-24.04, attested on macos

## Cases

### name-on-darwin

a Mac's kernel says its name

Case file: `programs/uname/cases/name-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.

Run 1: `uname -s`, which answers exit 0.

Standard output:

```text
Darwin
```

Status:

- macos: attested by runner `0d777542` on macOS 26.6.2, at 2026-12-02T10:31:09Z

### name-on-linux

a Linux kernel says its name

Case file: `programs/uname/cases/name-on-linux.spec.yaml`

- Runs on ubuntu-24.04, as a case of the Linux kernel alone.
- Environment: `HOME=$WORKDIR`.

Run 1: `uname -s`, which answers exit 0.

Standard output:

```text
Linux
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, uname (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
