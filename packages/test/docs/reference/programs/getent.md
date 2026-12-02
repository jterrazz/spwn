# getent

`getent passwd`, as far as a case has said what it answers: the line of an account the state knows, its group the number of the account and its comment its name, as root's are. The machine's own user is named after the account a guest was made by, and an account that is not there prints nothing and exits 2, which no case can say, so both are refused. It reads nothing of a machine.

Runs on ubuntu-24.04.

## Scenarios

- `getent passwd <name>`: attested on ubuntu-24.04

## Cases

### root

root's account is its number 0, its home /root and its shell bash

Case file: `programs/getent/cases/root.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `getent passwd root`, which answers exit 0.

Standard output:

```text
root:x:0:0:root:/root:/bin/bash
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, getent (Ubuntu GLIBC 2.39-0ubuntu8.9) 2.39, at 2026-12-01T01:23:40Z
