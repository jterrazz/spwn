# library

Reads the three sources of the Library as one tree: the owner's files, what ships, and the shared sources this Mac follows.

## Contract

- Owns: how a file of the Library is found by its name and its kind, in the one source its name says, read strictly; never what a file means, which is its kind's owner's, nor the files that ship, which are data of the zone `store/`.
- Imports: `core/kernel`.
- Imported by: a program, which hands it what ships, the project folder, the shelf of the memory and the folder of its state; no brick.

The Library is everything that sets the program up, as files; `store/` is the source that ships with it, `@spwn`.

## Read it in five minutes

1. `contract/library.go`, `sources.go`, `errors.go`: the ten calls, their documents, each way they fail and its repair; beside them, what a program hands it.
2. `internal/domain/`: the rules, with nothing running: a name and its source (`name.go`), the closed list of kinds (`kind.go`), the one layout of a source (`layout.go`), the address of a shared one (`address.go`).
3. `internal/application/`: one use case per call, and the three things it needs from outside, `gateway/gateways.go`.
4. `internal/infrastructure/`: the owner's files read through the door (`files/`), the copies of the shared sources fetched by git (`git/`), and their record, kept by the program (`memory/`); `__legacy__/go/primitives/library/specs/fake/` is the fake of proofs.
5. `composition.go`: where the adapters meet the contract, and all a program knows of the brick.
6. `__legacy__/go/primitives/library/specs/library_test.go`: every declared outcome, once, through the derived command, `sources.*` over the fakes; `rules_test.go` holds the rules; `record_test.go`, a record no `sources add` wrote, refused before git runs. The adapters are proved through the program, in `__legacy__/go/app/specs/library_test.go`, but one rule the copies adapter holds alone, that a copy never leaves its folder, proved beside it in `git/copies_test.go`.

## Owns

- The name of a file of the Library: bare is the owner's, `@spwn/<name>` ships, `@<source>/<name>` is a shared source's; nothing picks a source a name does not say, so nothing shadows another.
- The layout of every source: one folder per kind, one file per thing, `<kind>/<name>.yaml`, which says its kind and no name.
- The calls `library.*` and `sources.*`, and every error code that starts with `library.`.
- The one read of an entry as a folder, `Files` in `composition.go`, which `app.Shelve` answers beside the calls: the entry's file and every file of the folder beside it, by their paths in the source, each read through the door, so a link fails the whole read. `library show` gives one file; an agent is a folder, and this read is the single entry `agents create --from` takes.

## Never

- A file of the owner written over, rewritten or deleted: `library new` and `library copy` create where nothing stands, and `library validate` says what to change.
- A shared source reached but over https or ssh, an address that carries a sign-in kept, or git asking at a terminal.
- A machine touched: `sources update` changes the files, and a machine takes them when it is applied.
- What a kind means: a plugin is `core/plugin`'s, an image the machine's; the Library reads every kind as a file.

## What is a seed here

- The owner's files are the folder of the project, the current one; a folder of his own for the Library comes with the setting that names it.
- A shared source will be followed at the tip of its default branch; a version or a branch named is owed.
- `library show --text` is owed: the answer always carries the text.
