# nc

OpenBSD's `nc -z -w 5 <host> <port>`, Ubuntu's, the ask of a check that is a host and a port, as far as a case has said what it answers: a port of the machine's own loopback a process listens on is said reached on stderr, exit 0, with the name the system's table of services gives the port, `*` for one of the dynamic range from 49152 that Ubuntu's table leaves unnamed; a host of the reserved `.invalid` domain, which no resolver resolves, is said unresolved, exit 1. A port nobody listens on exits 1 and prints nothing, which the case grammar cannot say, a port the table names is said by a name the state does not hold, and any other host needs a network it does not hold either: all three are refused. It reads nothing of a machine.

Runs on ubuntu-24.04.

## Scenarios

- `nc -z -w 5 <host> <port>`: attested on ubuntu-24.04

## Cases

### listened

a port of the loopback a process listens on is said reached on stderr, exit 0

Case file: `programs/nc/cases/listened.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=127.0.0.1`, `PORT=50432`.

Run 1: `nc -z -w 5 127.0.0.1 50432`, which answers exit 0.

Standard error:

```text
Connection to 127.0.0.1 50432 port [tcp/*] succeeded!
```

Status:

- ubuntu-24.04: attested by runner `dfbf8c51` on Ubuntu 24.04.5 LTS, at 2026-12-21T21:52:38Z

### unresolved

a host of the reserved .invalid domain resolves to nothing, exit 1

Case file: `programs/nc/cases/unresolved.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `nc -z -w 5 db.invalid 5432`, which answers exit 1.

Standard error:

```text
nc: getaddrinfo for host "db.invalid" port 5432: Name or service not known
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, at 2026-12-01T01:23:40Z
