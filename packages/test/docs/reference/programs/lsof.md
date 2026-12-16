# lsof

`lsof -nP -iTCP -sTCP:LISTEN -Fn` and `-Fnc`, on the Mac, the TCP sockets that listen, in fields: a line of the process, its command (modeled as `listener`) when requested by `-Fnc`, a line of the descriptor, then a line of the name, the address and port it listens at, `*` for every interface and an IPv6 address in brackets; nothing, exiting 1, when nothing listens, which no case says, since a case says the words of every refusal. Each listener is a process of its own, whose number and descriptor are constants the state does not hold. That a Mac prints those lines, exits 1 silent, and lists the sockets of the machine's user alone, is a HYPOTHESIS of 2026-11-30, settled by the first real run with `SYSTEM=macos`. A case starts a listener by `listening`. A kernel that is not a Mac's is refused. It reads nothing of a machine.

Runs on macos.

## Scenarios

- `lsof -nP -iTCP -sTCP:LISTEN -Fn`: unattested on macos
- `lsof -nP -iTCP -sTCP:LISTEN -Fnc`: unattested on macos

## Cases

### listening

the ports that listen, on every interface and on the loopback of each family

Case file: `programs/lsof/cases/listening.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=0.0.0.0`, `PORT=8080`.
- Starts `listening` with `ADDRESS=127.0.0.1`, `PORT=5432`.
- Starts `listening` with `ADDRESS=::1`, `PORT=5432`.

Run 1: `lsof -nP -iTCP -sTCP:LISTEN -Fn`, which answers exit 0.

Standard output:

```text
p400
f5
n127.0.0.1:5432
p401
f5
n[::1]:5432
p402
f5
n*:8080
```

Run 2: `lsof -nP -iTCP -sTCP:LISTEN -Fnc`, which answers exit 0.

Standard output:

```text
p400
clistener
f5
n127.0.0.1:5432
p401
clistener
f5
n[::1]:5432
p402
clistener
f5
n*:8080
```

Status:

- macos: pending, no real run attested it
