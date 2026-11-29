# git

Set how a machine signs what it commits.

It is the smallest real extension: one setting, given to the core's `setting` brick, which owns the calls that set, read and undo it. It has a domain and nothing else, on purpose: no call of its own, so no contract; no use case, so no application; nothing of the host, so no infrastructure. A layer exists when something lives in it.

```sh
.artifacts/go/spwn-next setting set dev git-signing on
.artifacts/go/spwn-next setting unset dev git-signing
```

## Read it in two minutes

1. `extension.go`: the declaration: one grant, one setting.
2. `internal/domain/signing.go`: the rule, pure: on or off, and the steps that make each so.
3. `specs/git_test.go`: the conformance suite of the API.

## Owns

- The setting `git-signing`: its values, the steps of each, the steps that undo it.

## Never

- A call: setting a value is `setting.set`, in the core.
- Running its steps: it answers them, and the core runs them on the machine.
- The identity of who commits, or a key: a sign-in is `extensions/accounts`.
