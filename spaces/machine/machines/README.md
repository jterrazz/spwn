# machines

The fleet, every Mac and its virtual machines, created, started, stopped and deleted.

It is the example of a brick with everything: a rule of its own, a port with two adapters, a call that destroys and a call that keeps answering.

```sh
.artifacts/go/spwn-next machines list
.artifacts/go/spwn-next machines start dev
.artifacts/go/spwn-next machines delete dev          # lists what is lost, and stops
.artifacts/go/spwn-next machines delete dev --yes
.artifacts/go/spwn-next machines watch --json        # the fleet, then again at each change
```

## Read it in five minutes

1. `contract/machines.go`, `errors.go`: four calls. `Delete` states what it destroys under `Confirm`; nothing else is needed for it to ask first.
2. `internal/domain/machine.go`: the rule, in one function: a running machine cannot be started. Its test runs with nothing else.
3. `internal/application/machines.go`: one use case per call. `Watch` answers the whole fleet at each change.
4. `internal/application/ports/host.go`: the one thing the brick needs from outside; `portstest/` is the suite every adapter passes.
5. `internal/infrastructure/tart/` and `fake/`: the technology, and the adapter of proofs.
6. `composition.go`: `Compose` picks `tart`; `Over` takes any host.
7. `specs/machines_test.go`: every declared outcome, the refusal without `--yes` and the watch included, as text and as a document.

## Owns

- The machine and its state, and the rule of what may be done in which state.
- The calls `machines.list`, `machines.start`, `machines.delete`, `machines.watch`, and every error code that starts with `machines.`.
- The port `Host` and its adapters: no other brick speaks to what runs the machines.

## Never

- A setting, an account or a port of a machine: each has its brick, which asks `machines.list` through this contract.
- Asking for the confirmation, or reading `--yes`: `core/command` does, from the `Confirm` of the declaration.
- Which technology runs a machine, outside `internal/infrastructure/`: the application sees `Host` alone.
- An agent placed on a machine: `spaces/agent/agents`, which needs this brick and is never needed by it.

## What is a seed here

- Two states, and no call that creates or stops a machine yet.
- The adapter is proved against a stand-in for the `tart` program, never against a real machine.
- A watch looks at the fleet every second; nothing is pushed by the host.
