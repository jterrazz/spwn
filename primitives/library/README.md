# library

Reads the three sources of the Library as one tree: the owner's files, what ships, and the shared sources this Mac follows.

## Contract

- Owns: how a file of the Library is found by its name and its kind, in the one source its name says, read strictly; never what a file means, which is its kind's owner's, nor the files that ship, which are data of the zone `store/`.
- Imports: `core/kernel`.
- Imported by: a program, which hands it what ships, the project folder, the shelf of the memory and the folder of its state; no brick.

The Library is everything that sets the program up, as files; `store/` is the source that ships with it, `@spwn`.

## Read it in five minutes

1. `contract/library.ts`, `sources.ts`, `modes.ts`, with their documents in `documents.ts` and their inputs in `inputs.ts`: the ten calls, each way they fail and its repair; beside them, `ports.ts`, what a program hands it, a tree of files (`Filesystem`) among them.
2. `internal/domain/`: the rules, with nothing running: a name and its source (`name.ts`), the closed list of kinds, the Machine's five (`kind.ts`), the one layout of a source (`layout.ts`), the address of a shared one (`address.ts`), and the paths of a tree, none of which climbs out of it (`filesystem.ts`).
3. `internal/application/`: the use cases, the read of the sources (`reading.ts`), the lists and the read of an entry whole (`listing.ts`), the files of yours written (`writing.ts`), the check (`validate.ts`), the shared sources (`sources.ts`) and the layout (`layout.ts`), gathered by `library.ts`; and the things it needs from outside, `gateway/gateways.ts`.
4. `internal/infrastructure/`: the owner's files read through the door (`files/`), the copies of the shared sources fetched by git (`git/copies.ts`), each read only while it stands at the commit its record holds and holds that commit's files alone, the clones the owner keeps read through git's objects alone at that commit while their HEAD is it (`git/clones.ts`), and their record, kept by the program (`memory/`).
5. `composition.ts`: where the adapters meet the contract, and all a program knows of the brick.
6. `specs/library/`: `outcomes/`, every declared outcome, once, through the derived command, over the doubles of `__setup__/`; `rules/` holds the rules; `record/`, a record no `sources add` wrote, refused before git runs; `entry/`, an entry read whole as bytes that never run, a link failing the whole read. The adapters hold their own rules beside them: a copy never leaves its folder nor is read at another commit or holding another file (`git/__tests__/`), and no path leaves the folder the door holds (`files/__tests__/`).

## Owns

- The name of a file of the Library: bare is the owner's, `@spwn/<name>` ships, `@<source>/<name>` is a shared source's; nothing picks a source a name does not say, so nothing shadows another.
- The layout of every source: one folder per kind, one file per thing, `<kind>/<name>.yaml`, which says its kind and no name; a plugin may instead be its own folder, `plugins/<name>/plugin.yaml`, holding beside its manifest only `files/`, `scripts/` and `bin/` (ADR-028), read so from a source of the owner, a shared one and the store alike; one plugin written both ways is refused.
- The calls `library.*` and `sources.*`, and every error code that starts with `library.`.
- The one read of an entry as a folder, `files` in `composition.ts`, which the program answers beside the calls: the entry's file and every file of the folder beside it, by their paths in the source, each read through the door as its bytes, so a link fails the whole read. `library show` gives one file.

## Never

- A file of the owner written over, rewritten or deleted: `library new` and `library copy` create where nothing stands, and `library validate` says what to change.
- A shared source followed but two ways. A repository reached over https or ssh and nothing else, copied into the program's own folder. Or a clone the owner keeps: a git work tree named by an absolute path of this Mac, owned by him, whose origin is such an address; never `file://`, never a folder that is no repository. Either is read only at the commit its record holds, by its whole hash. In a clone the program reads git's objects alone, its own store's and never one it borrows, the commit's own and never a replacement `git replace` keeps, each checked against its name down from the commit's to the source's folder and below it alone, never the files laid in the folder, and never fetches, checks out, writes or runs a filter of the clone; no clone lies under the data of any channel of the program, by its path or its real path; a clone whose HEAD is another commit is refused until `sources update` (`library.clone-moved`).
- An address that carries a sign-in kept, a query, a fragment or an ssh user other than `git` among them, or git asking at a terminal.
- A machine touched: `sources update` changes the files, and a machine takes them when it is applied.
- What a kind means: a plugin is `core/plugin`'s, an image the machine's; the Library reads every kind as a file.
- A file of a source run: whatever an entry carries, a program or a script, is read as its bytes and nothing else.
- A copy of a shared source read at any commit but the one its record holds, by its whole hash, or while it holds a file that commit does not, changed, added or ignored.

## What is a seed here

- The owner's files are the folder of the project, the current one; a folder of his own for the Library comes with the setting that names it.
- A shared source will be followed at the tip of its default branch; a version or a branch named is owed. A clone is followed at its HEAD, taken by `sources add --clone` and `sources update`, and nothing is fetched into it.
- The files of a clone's work tree that differ from its HEAD are never counted: `sources list`, `add` and `update` say "not counted", since `git status` would run the filters the clone's own configuration names. A clone that cannot be read is said in `sources list` by the code of its failure, beside the others.
- Still false: a paired Mac's commit of the same source is compared by eye in `sources list`, never by the window.
- `library show --text` is owed: the answer always carries the text.
