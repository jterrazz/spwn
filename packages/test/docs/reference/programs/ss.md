# ss

`ss -Hltn`, on Ubuntu, the TCP sockets of the machine that listen, one line each and no head: its state, its two queues, the address and port it listens at, an IPv6 address in brackets, `*` for every interface, and the peer it waits for, any port of its family. Each address is pushed right to the widest one and each port left, as Ubuntu wrote them on 2026-12-23. The queues are constants the state does not hold. The real order of several listeners changes from one machine to the next, so a case starts one. A case starts a listener by `listening`. A kernel that is not Linux is refused. It reads nothing of a machine.

Runs on ubuntu-24.04.

## Scenarios

- `ss -Hltn`: run by no case on ubuntu-24.04

## Cases

### every-interface

a port that listens on every interface

Case file: `programs/ss/cases/every-interface.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=::`, `PORT=8080`.

Run 1: `ss -Hltn`, which answers exit 0.

Standard output:

```text
LISTEN 0      4096   *:8080 *:*
```

Status:

- ubuntu-24.04: pending, no real run attested it

### loopback

a port that listens on the loopback alone

Case file: `programs/ss/cases/loopback.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=::1`, `PORT=5432`.

Run 1: `ss -Hltn`, which answers exit 0.

Standard output:

```text
LISTEN 0      4096   [::1]:5432 [::]:*
```

Status:

- ubuntu-24.04: pending, no real run attested it

### several

three ports that listen, their addresses and ports aligned to the widest

Case file: `programs/ss/emulated/several.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=127.0.0.1`, `PORT=80`.
- Starts `listening` with `ADDRESS=::1`, `PORT=80`.
- Starts `listening` with `ADDRESS=::`, `PORT=65000`.

Run 1: `ss -Hltn`, which answers exit 0.

Standard output:

```text
LISTEN 0      4096   127.0.0.1:80    0.0.0.0:*
LISTEN 0      4096       [::1]:80       [::]:*
LISTEN 0      4096           *:65000       *:*
```

Status:

- ubuntu-24.04: pending, no real run attested it
