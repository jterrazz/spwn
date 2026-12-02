# storage

See what a machine keeps, free what it can rebuild, and erase or move what the home of This Mac keeps.

It is the second extension, in the same form as `accounts` with a different shape: numbers instead of rows, calls that destroy, and something of the host to read, which it reaches through a contract of its own with two adapters. Its erase and its move reach the files of the home through `Machine.Home`, the door of This Mac.

```sh
.artifacts/go/spwn storage show dev
.artifacts/go/spwn storage free dev            # says what is lost, and stops
.artifacts/go/spwn storage free dev --yes
.artifacts/go/spwn storage erase 'This Mac' npm                  # lists what goes, and asks for the name
.artifacts/go/spwn storage erase 'This Mac' npm --confirm npm
.artifacts/go/spwn storage move 'This Mac' npm --confirm npm
```

## Read it in five minutes

1. `extension.go`: the declaration: two grants, four calls, a key, a page, a check; no kind.
2. `contract/storage.go`: the calls and their documents; `Free` states what it destroys under `Confirm`, and `Erase` and `Move` ask for the plugin's name typed again. `contract/acts.go`: what each plugin's erase takes, and the folder each plugin left with the command that has its tool say where it keeps it now.
3. `internal/domain/disk.go`: the rules, pure: a disk read from what `df` prints, nearly full under a tenth free.
4. `internal/application/disk.go`: the machine's disk asked through the handle; the host's images asked through its contract. `internal/application/acts.go`: the erase and the move, through the home.
5. `internal/application/gateway/images.go`: where the host keeps images, whatever the place; `__legacy__/go/extensions/storage/specs/gatewaytest/` is the suite every adapter passes.
6. `internal/infrastructure/local/` and `__legacy__/go/extensions/storage/specs/fake/`: a folder of this host, and the adapter of proofs.
7. `page/storage.go`, `__legacy__/go/extensions/storage/specs/storage_test.go`, `__legacy__/go/extensions/storage/specs/outcomes_test.go`, `__legacy__/go/extensions/storage/specs/acts_test.go`, `__legacy__/go/extensions/storage/specs/secrets_test.go`: the presenter of the page, the reads on each fake system, every declared outcome, the erase and the move on a real folder, and no credential in an output. `specs/stories/`: the commands through the built program, on a home seeded with the released Spwn's tree.

## Owns

- What a machine's disk holds and has free, and the rule of when it is nearly full.
- What of a machine's home its tools rebuild, a folder per plugin, named by its whole path from the home the machine names once, and sized by `du` on its own file system with no link followed, within 30 seconds a folder: a folder not there is no row, one that could not be read or was too slow to size is named with why, never sized.
- What a plugin keeps in the home of This Mac that nothing rebuilds, and its erase: every folder judged before any goes, listed in the question, and taken only once the plugin's name is typed again; `--yes` answers nothing.
- The folder a plugin's tool left in the home of This Mac before its settings sent it elsewhere, and its move: to where the tool's own settings say it keeps it now, read from their file with no program run and as a path below the home, and only once the plugin's name is typed again; a place that holds anything is never replaced.
- The calls `storage.show`, `storage.free`, `storage.erase` and `storage.move`, and every error code that starts with `storage.`.
- The key `storage` of a Machinefile, the page `storage`, the check `nearly-full`.
- The contract `Images` and its adapters: where the host keeps the images of its machines.

## Never

- A file of the host outside its adapters and the home of This Mac: the grant `host-files` is what lets `local/` import `os`, and what opens `Machine.Home`; a rule refuses `os` anywhere else.
- A link followed by an erase or a move: the door refuses a folder that is one, or one on its way, and an erase removes one under it as a name.
- A folder the released Spwn keeps, or one of the roots the system gives a program: the tables of the erase and the move name none, the place a move lands at is the tool's own answer, and rules K-05 and M-05 refuse a file that names one.
- A second place for images as a concept of the core: it is a contract here until a second place is asked for.
- Building, keeping or removing an image: `image`, in the core.
- Freeing without the word: `Free` declares what is lost, and the core asks.

## What is a seed here

- What is freed is the caches of the machine, by one command; nothing is listed before it goes.
- An erase and a move act on This Mac alone: every other machine is the released Spwn's until the swap, and answers `storage.no-home`.
- The move knows one plugin, npm, and the Storage page does not list a folder left behind yet: a person names the plugin.
- A place a tool keeps its folder at that already holds a folder is refused, never merged: a cache the tool rebuilt there stays, and so does the folder it left.
