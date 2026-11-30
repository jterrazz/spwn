# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

It is the example of a core brick with everything: a rule of its own, a gateway of its application with three adapters, a call that destroys and a call that keeps answering. It is also where a host learns what to draw: `machines.show` answers the pages of a machine as open strings.

```sh
.artifacts/go/spwn machines list
.artifacts/go/spwn machines show dev --json    # its state, and pages: [{id, title, display, call}]
.artifacts/go/spwn machines start dev
.artifacts/go/spwn machines delete dev         # lists what is lost, and stops
.artifacts/go/spwn machines delete dev --yes
.artifacts/go/spwn machines watch --json       # the fleet, then again at each change
```

## Read it in five minutes

1. `contract/machines.go`, `errors.go`: five calls. `Delete` states what it destroys under `Confirm`; `Tab` is four strings.
2. `internal/domain/machine.go`: the rules, each in one function: a running machine cannot be started, only a running machine runs a command.
3. `internal/application/machines.go`: one use case per call. `Read` answers the pages it was handed, as they came.
4. `internal/application/gateway/host.go`: the one thing the brick needs from outside.
5. `internal/infrastructure/tart/`: the technology. `internal/infrastructure/replaced/`: the machines the released Spwn runs on this Mac, read only: listed by its own command line, read inside by `ssh` over the block it keeps, never started or deleted (`machine.released`). It runs both programs through the door of `core/engine/system`.
6. `composition.go`: `Compose` picks `tart`, `Replaced` picks `replaced`; `Fleet` is the calls, and what the engine alone asks: find a machine, run a command on it.
7. `specs/machines_test.go`: every declared outcome, the refusal without `--yes` and the watch included, as text and as a document.
8. `specs/gatewaytest/`, `specs/fake/`, `specs/standin/`, `specs/replaced/`: the suite every adapter passes (its half that only reads, `Reads`, for `replaced`), the adapter of proofs, what stands in for the `tart` program when a proof runs the built binary, and the Mac the released Spwn leaves, seen through its two programs.

## Owns

- The machine and its state, and the rule of what may be done in which state.
- The calls `machines.list`, `machines.show`, `machines.start`, `machines.delete`, `machines.watch`, and every error code that starts with `machine.`.
- The contract `Host` and its adapters: nothing else speaks to what runs the machines.
- The shape of a page on the wire: four open strings.

## Never

- Which pages exist: every part of the program gives its own through `core/extension`, and the engine hands the list in.
- A value of a machine (a setting, what it keeps): the core brick or the extension that owns the noun.
- Asking for the confirmation, or reading `--yes`: `core/kernel/command` does, from the `Confirm` of the declaration.
- An agent placed on a machine: `core/agent/agent`, which needs this brick and is never needed by it.

## What is a seed here

- Two states, and no call that creates or stops a machine yet; `hypervisor` and `image` open when one does.
- The adapters are proved against stand-ins for their programs, never against a real machine.
- A watch looks at the fleet every second, every thirty on `replaced`; nothing is pushed by the host.
- The program still composes `tart`; nothing hands it `Replaced` yet.
