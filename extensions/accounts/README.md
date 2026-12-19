# accounts

Sign a machine in to the services its tools need.

It is the specimen of an extension: everything it adds to the program is the one value of `extension.go`, each line a concept of the API. Delete this folder and its line in `__legacy__/go/app/extensions.go`: the program builds, and nothing of the core or of a host changes.

```sh
.artifacts/go/spwn accounts list dev
.artifacts/go/spwn accounts sign-in dev gh      # answers the code the provider asks to be pasted
.artifacts/go/spwn accounts sign-out gh --on dev --yes
.artifacts/go/spwn machines show dev --json     # its page, among the pages of the machine
```

## Read it in five minutes

1. `extension.go`: the declaration, and the one file a stranger reads: its name, its grant, its kind, its three calls, its key, its page, its check.
2. `contract/signins.go`: the calls, their documents, each way they fail and its repair. `contract/provider.go`: what an entry of its kind declares.
3. `store/sign-in/gh.yaml`: a provider, as data. Adding one is a file, here or in a project, under a name the extension does not ship.
4. `internal/domain/signin.go`: the rules, pure: what the provider's own program says of who is signed in; an address never shown whole.
5. `internal/application/signins.go`: one use case per call, the plan of the key, the check. The machine is reached through the handle alone.
6. `page/signins.go`: the presenter, which folds what `accounts.list` answered into the blocks of the page; it asks for nothing.
7. `__legacy__/go/extensions/accounts/specs/accounts_test.go`: the conformance suite of the API, then every declared outcome.

It reaches a machine only through the handle and keeps nothing on the host, so it has no gateway of its application and no `internal/infrastructure`; `extensions/storage` has both.

`extension.yaml`, `skill/SKILL.md` and `display/contract.ts` are generated from the value by `make skeleton-generate`.

## Owns

- The sign-in: who is signed in to what on a machine, and the rule that reads it.
- The calls `accounts.list`, `accounts.sign-in`, `accounts.sign-out`, and every error code that starts with `accounts.`.
- The key `signins` of a Machinefile, the page `sign-ins`, the check `expired`.
- The kind `sign-in` of store entry, and the providers it ships.
- The sign-ins as a domain: which exist, which expired, how one is started. The custody of what signs in, a secret or a cookie, is not here: the vault of the core keeps it, `core/engine/vault`, and this extension asks for a name.

## Never

- Running a command by itself: `os/exec` is closed to it, and the handle is the only way to a machine.
- Applying its own plan: it answers steps, and the core shows them, asks, and runs them.
- Another extension, or a brick of the core: it imports `core/extension` and itself.
- A provider written in code: a provider is an entry of the store.
- A consent the operating system gives: `permissions`, in the core.
- A secret kept: an extension keeps nothing only the owner can redo, and the vault is the core's.

## What is a seed here

- A sign-in is started and its code answered; a provider whose program waits for the paste needs a handle that starts a command without waiting, which the API does not give yet.
- The vault of the core is an outline, so nothing keeps a secret yet, and no agent is granted one.
