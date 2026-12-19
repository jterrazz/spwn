# storage

See what a machine keeps, free what it can rebuild, and erase or move what the home of This Mac keeps.

It is the second extension, in the same form as `accounts` with a different shape: numbers instead of rows, calls that destroy, and something of the host to read, which it reaches through a contract of its own with two adapters. Its erase and its move reach the files of the home through `Machine.home`, the door of This Mac.

```sh
spwn storage show --on dev
spwn storage free --on dev            # says what is lost, and stops
spwn storage free --on dev --yes
spwn storage erase npm                # lists what goes, and asks for the name
spwn storage erase npm --confirm npm
spwn storage move npm --confirm npm
```

## Read it in five minutes

1. `extension.ts`: the one value: two grants, four calls, a key, a page, a check; no kind. Its manifest is `extension.yaml`, held byte for byte by `specs/storage/command/command.test.ts`.
2. `contract/storage.ts`: the calls and their documents; `free` states what it destroys under `confirm`, and `erase` and `move` ask for the plugin's name typed again. `contract/acts.ts`: what each plugin's erase takes, what a free empties, and the folder each plugin left with the file whose settings say where its tool keeps it now.
3. `internal/domain/`: the rules, pure: the volume each system's disk is read on, a Mac's the one its data is on, a disk read from what `df` prints, nearly full under a tenth free, a folder sized from what `du` prints, the place a tool's settings name.
4. `internal/application/disk.ts`: the machine's disk asked through the handle; the host's images asked through their gateway; each `du` held to a bound the composition hands. `internal/application/acts.ts`: the erase and the move, through the home. `internal/application/page.ts`: the presenter of the Storage page.
5. `internal/application/gateway/`: where the host keeps images, whatever the place, and the bound of one read; `specs/storage/gateways/` is the suite every adapter of `Images` passes.
6. `internal/infrastructure/local/` and `specs/storage/__setup__/images.adapter.ts`: a folder of this host, and the adapter of proofs; `internal/infrastructure/timer/`: the bound on this host's clock.
7. `specs/storage/`: the reads on each system of the emulator, every declared outcome, the erase and the move on a real folder, the page byte for byte, and no credential in an output, each Go test of `__legacy__/go/extensions/storage` under its name. `specs/stories/`: the commands through the built program.

## Owns

- What a machine's disk holds and has free, read on the volume of its system, a Mac's the one its data is on, never its sealed root, and the rule of when it is nearly full.
- The images the host keeps, read for This Mac and never for a virtual machine, which keeps none of its own.
- What of a machine's home its tools rebuild, a folder per plugin, named by its whole path from the home the machine names once, and sized by `du` on its own file system with no link followed, within 30 seconds a folder: a folder not there is no row, one that could not be read or was too slow to size is named with why, never sized.
- What a plugin keeps in the home of This Mac that nothing rebuilds, and its erase: every folder judged before any goes, listed in the question, and taken only once the plugin's name is typed again; `--yes` answers nothing.
- The folder a plugin's tool left in the home of This Mac before its settings sent it elsewhere, and its move: to where the tool's own settings say it keeps it now, read from their file with no program run and as a path below the home, and only once the plugin's name is typed again; a place that holds anything is never replaced.
- The calls `storage.show`, `storage.free`, `storage.erase` and `storage.move`, and every error code that starts with `storage.`.
- The key `storage` of a Machinefile, the page `storage`, the check `nearly-full`.
- The contract `Images` and its adapters: where the host keeps the images of its machines.

## Never

- A file of the host outside its adapters and the home of This Mac: the grant `host-files` is what lets `local/` import `node:fs` (I-09), and what opens `Machine.home`; a rule refuses `node:fs` anywhere else.
- A link followed by an erase or a move: the door refuses a folder that is one, or one on its way, and an erase removes one under it as a name.
- A folder another program keeps, or one of the roots the system gives a program: the tables of the erase and the move name none, the place a move lands at is the tool's own answer, and rules K-05 and M-05 refuse a file that names one.
- A second place for images as a concept of the core: it is a contract here until a second place is asked for.
- Building, keeping or removing an image: `image`, in the core.
- Freeing without the word: `free` declares what is lost, and the core asks. On This Mac, whose `.cache` holds the caches of every program of its owner, a yes alone frees nothing: the owner types `--folder .cache` beside it, and the page of This Mac offers no Free (plan amendment 97).
- A link followed while the images are sized: `local/` walks the host's folder one listing at a time, counts a link as the link, and stops when the read's context ends. It is the one file listed by rule I-16 as still reading outside the door, which has no act that sizes a folder of the host.

## What is a seed here

- What is freed is the caches the page lists and the home's `.cache`, by one command; nothing is listed before it goes.
- An erase and a move act through the home the machine hands, the one door of its files: This Mac's through the door of its files, a virtual machine's through the engine's guest door, its own commands (plan amendments 158 (S3) and 159); each judges before it changes anything: a link on the way, a file of another account or another disk, a file of a second name, a place held or kept by another program refuse it. A machine that hands no home answers `storage.no-home`.
- The move knows one plugin, npm, and the Storage page does not list a folder left behind yet: a person names the plugin.
- A place a tool keeps its folder at that already holds a folder is refused, never merged: a cache the tool rebuilt there stays, and so does the folder it left.
