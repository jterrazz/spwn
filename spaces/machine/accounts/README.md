# accounts

The sign-ins of a machine, its passwords and what each agent is granted.

It is the example of a slot filled by code, and of a brick with no ceremony: it publishes no call yet, so it has no contract, no application, no port and no adapter. It holds one rule and offers it to the slot `setting` of `settings`, under the key `git-signing`.

```sh
.artifacts/go/spwn-next settings set dev git-signing on
```

## Read it in five minutes

1. `brick.yaml`: `fills:` names the slot and the key. That declaration is what the rules read.
2. `internal/domain/signing.go`: the rule, pure: on or off, and what follows.
3. `composition.go`: `Fillers`, all a program sees. `apps/spwn/composition` hands it to `settings` in one line.

## Owns

- What signing commits means on a machine, and the key `git-signing`.

## Never

- Keeping the value, or deciding when the effect runs: `settings`, which owns the slot and never names this key.
- Putting itself in the program: `apps/spwn/composition` lists the fillers; no other brick may name one.
- A consent macOS gives: `permissions`.

## What is a seed here

- The effect says what follows and changes nothing on the machine yet.
