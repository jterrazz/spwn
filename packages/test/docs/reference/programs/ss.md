# ss

`ss -Hltn`, on Ubuntu, the TCP sockets of the machine that listen, one line each and no head: its state, its two queues, the address and port it listens at, an IPv6 address in brackets, and the peer it waits for, any port of its family. The queues are constants the state does not hold, and the padding of the columns is a HYPOTHESIS of 2026-11-30, settled by the first real run that starts a listener: a reader splits a line on its blanks. A case starts a listener by `listening`. A kernel that is not Linux is refused. It reads nothing of a machine.

Runs on ubuntu-24.04.

## Scenarios

- `ss -Hltn`: unattested on ubuntu-24.04

## Cases

### listening

the ports that listen, on every interface and on the loopback

Case file: `programs/ss/cases/listening.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=::`, `PORT=8080`.
- Starts `listening` with `ADDRESS=::1`, `PORT=5432`.

Run 1: `ss -Hltn`, which answers exit 0.

Standard output:

```text
LISTEN 0      4096   [::1]:5432                  [::]:*
LISTEN 0      4096   [::]:8080                   [::]:*
```

Status:

- ubuntu-24.04: pending, no real run attested it
