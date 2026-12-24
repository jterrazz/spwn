# lsof

`lsof -nP -iTCP -sTCP:LISTEN -Fn` and `-Fnc`, on the Mac, the TCP sockets that listen, in fields: a line of the process, its command (modeled as `listener`) when requested by `-Fnc`, a line of the descriptor, then a line of the name, the address and port it listens at, `*` for every interface and an IPv6 address in brackets; nothing, exiting 1, when nothing listens. Each listener is a process of its own, whose number and descriptor are constants the state does not hold, and which a case reads as any number. A real Mac attested the loopback of both families and the silence; `*` waits for one, since a real run opens nothing beyond the loopback of its guest. That a Mac lists the sockets of the machine's user alone is a HYPOTHESIS of 2026-11-30, which a real run by two users would settle. A case starts a listener by `listening`. A kernel that is not a Mac's is refused. It reads nothing of a machine.

Runs on macos.

## Scenarios

- `lsof -nP -iTCP -sTCP:LISTEN <fields:-Fn|-Fnc>`: unattested on macos

## Cases

### every-interface

a port that listens on every interface is said with a star

Case file: `programs/lsof/cases/every-interface.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=0.0.0.0`, `PORT=8080`.

Run 1: `lsof -nP -iTCP -sTCP:LISTEN -Fn`, which answers exit 0.

Standard output:

```text
p{{integer:1-6}}
f{{integer:1-3}}
n*:8080
```

Run 2: `lsof -nP -iTCP -sTCP:LISTEN -Fnc`, which answers exit 0.

Standard output:

```text
p{{integer:1-6}}
clistener
f{{integer:1-3}}
n*:8080
```

Status:

- macos: pending, no real run attested it

### listening

the ports that listen on the loopback of each family

Case file: `programs/lsof/cases/listening.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.
- Starts `listening` with `ADDRESS=127.0.0.1`, `PORT=5432`.
- Starts `listening` with `ADDRESS=::1`, `PORT=5432`.

Run 1: `lsof -nP -iTCP -sTCP:LISTEN -Fn`, which answers exit 0.

Standard output:

```text
p{{integer:1-6}}
f{{integer:1-3}}
n127.0.0.1:5432
p{{integer:1-6}}
f{{integer:1-3}}
n[::1]:5432
```

Run 2: `lsof -nP -iTCP -sTCP:LISTEN -Fnc`, which answers exit 0.

Standard output:

```text
p{{integer:1-6}}
clistener
f{{integer:1-3}}
n127.0.0.1:5432
p{{integer:1-6}}
clistener
f{{integer:1-3}}
n[::1]:5432
```

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z

### none

a machine where nothing listens says nothing, exit 1

Case file: `programs/lsof/cases/none.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `lsof -nP -iTCP -sTCP:LISTEN -Fnc`, which answers exit 1.

Status:

- macos: attested by runner `484f07c5` on macOS 26.6.2, at 2026-12-24T12:05:03Z
