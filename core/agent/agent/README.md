# agent

The agents of a project, with their identity, their mind and their runs.

It is the example of a brick of one space that needs a brick of the space below: `agents.start` puts an agent on a machine, and learns what it must of the machine from `machines.list`.

```sh
.artifacts/go/spwn agents start ada dev
```

## Read it in five minutes

1. `contract/place.go`: the call and the three ways it fails.
2. `internal/domain/placement.go`: the rule: an agent works only on a running machine. `Machine` there is this brick's own two fields, never the document of `machines`.
3. `internal/application/agents.go`: the fleet asked through `call.Ask`, translated, then the rule.
4. `composition.go`: `Compose` receives the calls the brick may ask.
5. `specs/agents_test.go`: every declared outcome, the Machine space stood in for by one contract.

It keeps nothing and reaches nothing itself, so it has no gateway of its application and no `internal/infrastructure`: a layer a brick does not need is absent.

## Owns

- The agent, and the rule of where one may work.
- The call `agents.start`, and every error code that starts with `agents.`.

## Never

- The state of a machine: `machines` owns it; this brick asks, and keeps no copy.
- Starting the machine for the person: the refusal names the repair, `machines start`, and stops.
- Being needed by a brick of `core/machine/`: the zones import downward only, and a rule refuses it.
- A message posted for an agent: `primitives/board`, which an agent uses like anyone.

## What is a seed here

- An agent is a name: no identity, no mind, no run yet.
- A placement is answered and not kept.
