# storage

See what a machine keeps, and free what it can rebuild.

It is the second extension, in the same form as `accounts` with a different shape: numbers instead of rows, a call that destroys, and something of the host to read, which it reaches through a contract of its own with two adapters. Nothing of the API was changed to hold it.

```sh
.artifacts/go/spwn storage show dev
.artifacts/go/spwn storage free dev            # says what is lost, and stops
.artifacts/go/spwn storage free dev --yes
```

## Read it in five minutes

1. `extension.go`: the declaration: two grants, two calls, a key, a page, a check; no kind.
2. `contract/storage.go`: the calls and their documents; `Free` states what it destroys under `Confirm`.
3. `internal/domain/disk.go`: the rules, pure: a disk read from what `df` prints, nearly full under a tenth free.
4. `internal/application/disk.go`: the machine's disk asked through the handle; the host's images asked through its contract.
5. `internal/application/gateway/images.go`: where the host keeps images, whatever the place; `specs/gatewaytest/` is the suite every adapter passes.
6. `internal/infrastructure/local/` and `specs/fake/`: a folder of this host, and the adapter of proofs.
7. `page/storage.go`, `specs/storage_test.go`, `specs/outcomes_test.go`: the presenter of the page, the reads on each fake system, and every declared outcome.

## Owns

- What a machine's disk holds and has free, and the rule of when it is nearly full.
- What of a machine's home its tools rebuild, a folder per plugin, named by its whole path from the home the machine names once, and sized by `du` on its own file system with no link followed, within 30 seconds a folder: a folder not there is no row, one that could not be read or was too slow to size is named with why, never sized.
- The calls `storage.show` and `storage.free`, and every error code that starts with `storage.`.
- The key `storage` of a Machinefile, the page `storage`, the check `nearly-full`.
- The contract `Images` and its adapters: where the host keeps the images of its machines.

## Never

- A file of the host outside its adapters: the grant `host-files` is what lets `local/` import `os`, and a rule refuses it anywhere else.
- A second place for images as a concept of the core: it is a contract here until a second place is asked for.
- Building, keeping or removing an image: `image`, in the core.
- Freeing without the word: `Free` declares what is lost, and the core asks.

## What is a seed here

- What is freed is the caches of the machine, by one command; nothing is listed before it goes.
