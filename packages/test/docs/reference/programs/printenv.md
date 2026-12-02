# printenv

`printenv HOME`, the home of the user as a command run on the machine is handed it, wherever that command starts. It reads nothing of a machine it writes.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `printenv HOME`: attested on ubuntu-24.04, attested on macos

## Cases

### home

the home of the user, as a command run on the machine is handed it

Case file: `programs/printenv/cases/home.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `printenv HOME`, which answers exit 0.

Standard output:

```text
$WORKDIR
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, printenv (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, at 2026-12-02T10:31:09Z
