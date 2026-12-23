# ss

`ss -Hltn`, on Ubuntu, the TCP sockets of the machine that listen, one line each and no head: its state, its two queues, the address and port it listens at, an IPv6 address in brackets, `*` for every interface, and the peer it waits for, any port of its family. Each address is pushed right to the widest one and each port left, as Ubuntu wrote them on 2026-12-23. The queues are constants the state does not hold. The real order of several listeners changes from one machine to the next, so a case starts one. A case starts a listener by `listening`. A kernel that is not Linux is refused. It reads nothing of a machine.

Runs on ubuntu-24.04.

## Scenarios

- `ss -Hltn`: attested on ubuntu-24.04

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

- ubuntu-24.04: attested by runner `c48891b2` on Ubuntu 24.04.5 LTS, at 2026-12-23T13:24:12Z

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

- ubuntu-24.04: attested by runner `c48891b2` on Ubuntu 24.04.5 LTS, at 2026-12-23T13:24:12Z
