# overview

One read of everything a machine needs from its owner.

It is the example of the core using its own API: its tab is an `extension.Tab` like any other, its call is bound like an extension's, and the checks it reads are every `Check` the program was given. It keeps nothing and reaches nothing, so it has no contract of its application and no `internal/infrastructure`: a layer a brick does not need is absent.

```sh
.artifacts/go/spwn overview read dev
```

## Read it in five minutes

1. `contract/overview.go`: one call, one document: the findings of a machine.
2. `internal/domain/finding.go`: the rule: a check that cannot be read is a finding, shown alone.
3. `internal/application/overview.go`: every check, on every reading, in the order given.
4. `composition.go`: the tab and the call, given as an `extension.Extension`.
5. `display/overview.ts`: the tab drawn from the document, and from nothing else.

## Owns

- The reading of a machine's findings, and the tab that shows it first.
- The calls `overview.read` and `overview.glance`: the second is the one line each `Glance` says of a machine, which the menu bar shows.
- What a failing check becomes, and a glance that cannot be read.

## Never

- A check: each is given by the part of the program that knows what can be wrong, and none is named here.
- A repair done for the person: a finding says its repair, and the person or an agent runs it.
- A count or an order of its own: findings are answered as the checks gave them.

## What is a seed here

- One machine at a time: the home that reads every machine at once opens with the window.
