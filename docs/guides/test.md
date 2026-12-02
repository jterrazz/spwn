# Test

What proves a change: the rules that read the tree, and the proofs that build the program and run it.

## The rules

A rule is one file of `specs/architecture/skeleton/`, named by its id, as `i01_zone_order.go`: its row (the id, its name in plain words, what it protects) and its check. `rules.go` lists them, family by family. Its fixtures are the file of the same name ending in `_test.go`: the smallest sound tree with one thing wrong, refused by that rule. What the rule says of each is kept whole in `reports/<id>.txt` and compared line for line; `make skeleton-generate` writes the reports again, so a changed sentence is a diff a reader sees. A rule with no fixture fails the suite. The engine that holds them is `primitives/quality`.

## The proofs

- **The specs of a unit** state every declared outcome of every call, once, with exact streams: `specs/` in each brick and each extension.
- **The conformance suite**, `core/engine/specs/extensiontest`, is run by the specs of every extension: what passes it can be held by the core.
- **The proofs of the assembly**, `app/specs/`, are the only ones no brick can hold: the deletion test, the wire test, the story and the documents of the demo, below.
- **The deletion test**, `app/specs/deletion_test.go`, copies the tree, deletes each extension and its line, regenerates, builds, runs the proofs of the core, and compares every file written by hand.
- **The coverage test**, `TestEveryConceptOfTheAPIIsUsedByALivingExtension`, fails when a concept of the API is used by no living extension; `TestEveryContributionPointIsUsedByAPluginOfTheStore` does the same for the keys of the manifest of a plugin. Both tables are `docs/reference/api-coverage.md`, generated.
- **The cases of a document**, `<unit>/specs/schema/<name>.cases.yaml`: each is a small document, the exact refusals it is read with, and the proofs it claims. Four rules hold them: every proof a property owes is a case or a line of `pending.txt`; a case and a line name a proof the document owes; the pending list only shrinks; a case exercises what it claims. The table is `docs/reference/schema-coverage.md`, generated.
- **The proofs on a system**: a case of a document claims the `effect` of a property with `proves: ['<path> effect']`, and the gate runs the case's document through the `Effects` of the document in `specs/architecture/skeleton/documents.go`, the one run on fake systems. It proves the effect only when `schema.Bites` sees it bite: green on the document, red with the property taken out, red again with each word or yes-or-no written there swapped. While no run is handed in, an `effect` claimed is refused. The fixtures of the rule "a case proves what it claims" show each refusal.
- **The agreement test**, `TestTheGeneratedSchemaAgreesWithTheReading`, holds the generated JSON Schema of a document against a judge that knows nothing of the reading and was not written here, the JSON Schema 2020-12 validator `github.com/santhosh-tekuri/jsonschema/v6`, on every case and every manifest of the store; a generated schema that is no valid JSON Schema fails it.
- **The wire test**, `app/specs/wire_test.go`, proves the documents of the core are the same bytes with no extension and with all.
- **The story**, `app/specs/story_test.go`, crosses the program through the built binary, its engine opened as Spwn Next opens it, its stdin held by `held` in `app/specs/held_test.go`; every run goes through `told` in `app/specs/home_test.go`, the one helper that hands a run its home and refuses an environment that leads out of it; `TestEveryRunOfTheProgramIsTold` refuses a process started by any other function of `app/specs`, and the built program handed to anything but `told`.
- **The documents of the demo**, `app/specs/documents_test.go`, read every document of every page of the desktop's demo a press reaches (`app/desktop/specs/pages/demo.json`) into the kernel's types, by the kit `core/engine/specs/documenttest`, and judge each by the kernel's check; the pages drawn as the reference draws them, which the check refuses, are listed there with why.
- **The plugging table**, `specs/architecture/skeleton/plugging_test.go`, holds `app/desktop/specs/pages/plugging.json` to the program: each method of the desktop's gateway is a call a handler answers; each page of the demo is plugged by one row, a call the program names or a gap; each call a button of the demo makes is named by the program or listed with why.
- **The stories of the command line**, `app/cli/specs/stories/`, are documents of `@jterrazz/test` that the cli specification runs on the built binary, in the workspace member `app/cli`: `make test` runs them, `make skeleton` and `make oracle-skeleton` do not, and a run of no story fails; `app/cli/specs/runner_test.go` refuses a story that names an environment of its own and code beside the runner ([ADR-002](../decisions/002-the-stories-of-the-command-line-run-on-the-cli-specification.md)). A story whose ground holds the fixture `open` runs each command with an engine open in its home, through the stand-in of Spwn Next the runner writes.
- **The engine's life**, `app/specs/engine_test.go`, each run through `told`: the engine dies with the process that holds its stdin, ends when its stdin closes, ends on SIGTERM, refuses a second engine on its socket, never takes a socket that answers or anything at its place that is no socket, takes no place from a variable, refuses an unclean home, a folder of its state that is a link, a file or not its owner's alone at 0700, a root of state that is a link, and a lock that is a link or a hard link, each leaving the released Spwn's state unchanged to the byte, and binds its socket and the agent's 0600 in a folder 0700.
- **The footprint story**, in the same file: in a home seeded with the released Spwn's whole tree, `specs/systems/released`, its socket answering and a recording `tart` first on the PATH, the engine is opened, asked every looking call of the desktop's pages, killed with no word, opened again and closed; every path is listed before and after, and the story fails on a seeded path whose bytes or time of change moved, the `station` and `tart` of `~/.local/bin` among them, on a new path outside the four `spwn-next` folders, or on any run of `tart`. Its twin builds the program as a Mac (`-X spwn.sh/app.computer=mac`, by `builtAsAMac`), so This Mac composes on Linux too: the whole PATH is a folder of stand-ins for every program a Mac path runs by its name, each writing its run down and answering a read what its model on the Mac of `specs/systems` answers, and the released command line and the `ssh` of a login record at their place in the home; it asks the looking calls of This Mac's pages and a beat of its clock as well, and fails on the same moves, on a looking call that fails unless it is refused with exactly the stream it names (a usage error never is), on a log line of a program no stand-in stands for, and on any run that is not one of its reads, each a line of `app/specs/footprint/reads-on-a-mac.txt` with why it changes nothing, a `du` of exactly one folder among them. It is a Mac in what it composes from that word alone: the login keychain and the password sheet are chosen by the system the program was built for, so on a Linux bench the vault holds no keychain and asks no sheet, and no gate proves what `security` and `osascript` do there. The programs a path runs by an absolute path, `/usr/bin/security`, `/usr/bin/osascript`, `/usr/bin/codesign`, `/usr/bin/open` and `/usr/bin/sudo`, no stand-in reaches: the engine's footprint on a real macOS, every program it runs and every file it writes, traced by dtrace over 40 minutes of beats, looking calls, page reads and a restart after `kill -9`, is the acceptance story `specs/acceptance/beside-today/`.

- **The sshd story** is no test: it is the program `specs/adapters/sshd/`, which `make sshd-story` runs by hand on a Linux bench with docker, never on a Mac and with no ssh agent. A guest is dialed under its pinned host key, and its program kept at this build, against a real sshd of OpenSSH in a throwaway container that the target builds and removes pass or fail ([ADR-017](../decisions/017-a-guests-own-program-is-written-beside-its-place-held-to-its-sum-there-and-kept-with-one-copy-before.md)).

## Run them

```sh
make oracle-skeleton           # all of the above but the sshd story, on the frozen Go
make oracle-skeleton-borders   # one line per rule and per proof, with its verdict
make oracle-test               # the Go module
make skeleton                  # the TypeScript: its toolchain's gates, the programs built for macOS, the door's cargo test, every bun test
make test                      # the door built and its cargo test, bun test of the members on Bun, then each member vitest runs
make sshd-story                # the sshd story, in a throwaway container: a Linux bench with docker
make -k mac                    # what only a Mac runs: on the throwaway macOS build VM
make oracle-world              # the Go oracle's engine on a world of fake programs: on tmp-bench3 or tmp-desktop1-build alone
make port-ssh                  # ssh2 on Bun against the Go link's door, dial and agent and a real sshd: on tmp-bench3, tmp-bench4 or tmp-desktop1-build alone
make kit-fuzz-long SEED=100001 # on demand: the TypeScript fake systems against the Go ones, 300,000 seeded sequences
```

`make oracle-world` runs where `/var/tmp/spwn-proof-guest` holds a throwaway guest's own words (`specs/systems/__setup__/world.ts`): a world handed to a built engine refuses to open anywhere else, since the Go oracle runs `/usr/bin/ssh`, `security`, `sudo`, `sandbox-exec`, `codesign`, `open` and `/bin/sh` by their paths, which no world shadows. Every other target leaves its tests out.

`make port-ssh` runs in the same guests, for the same reason (it opens a real sshd, a container on Linux, and the owner's `/usr/bin/ssh`): `specs/port/ssh-settle/run.sh` makes throwaway keys, the Go door and the sshd, writes the world the `*.guest.test.ts` files read, and removes it however the run ends. It proves the link's ssh transport, `ssh2` on Bun ([ADR-028](../decisions/028-the-link-rides-ssh2-pinned-and-patched-with-its-own-agent-wire.md)), against the Go link's own door, dial and agent; `chacha20-poly1305` missing and ssh2's own agent failing `session-bind` are findings it asserts, not skips. Only `capabilities.test.ts` of that folder runs in `make test`.

The proofs above are the Go oracle's. A TypeScript member keeps its tests in `__tests__/` beside the module, run by `bun test` on the Bun `.bun-version` pins; the members vitest still runs, the desktop among them, are run by `pnpm -r run test`. `specs/shipped/` is the check every Bun build to ship goes through: it reads the bundler's metafile, and refuses the program when a file of a `specs/` folder or a `fake/` is among its inputs, or when the metafile cannot be read.

The rules of the TypeScript tree are `specs/architecture/` beside the oracle's, run by `bun test` in `make skeleton`: the I rules and V-01 on the import graph the TypeScript compiler's parser reads, each fixture the sound tree with one thing wrong and the exact lines its rule says, and the repository judged against `specs/architecture/baseline.txt`. The direction of a brick's layers is the toolchain's layer map instead, declared in the `studio.config.ts` of `core`, `extensions` and `primitives`. Its [README](../../specs/architecture/README.md) maps the folder.

The door, `native/door`, is proved twice on each system, on real sockets and real folders of a temporary one: `make door-test` is its `cargo test`, the verbs alone, and the tests beside the file that loads it, `core/engine/system/internal/infrastructure/local/__tests__/`, go through the addon `make door` built, one of them from inside a program compiled there. A bare `bun test` of that folder needs `make door` first.

## On a Mac

What only a Mac runs is `make mac`: the gates run on Linux benches, where `make darwin` only builds the programs for macOS and `make oracle-darwin` only builds and vets the Go module for it. It is six targets, each refusing any host but a virtual Mac (`sysctl -n kern.hv_vmm_present` prints `1`), and `make -k mac` runs all six, one after the other, and is red when one is.

| Target          | Runs                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mac-test`      | the door built there, then `bun test` of the members on Bun, on macOS                                                                                              |
| `oracle-mac-go` | the Go oracle's `go test ./...` on darwin, with the tests of macOS alone: `confined_darwin_test.go`, `keychain_darwin_test.go`, `peer_test.go` on `LOCAL_PEERCRED` |
| `mac-door`      | `bun test` of `core/engine/system` through the door that ships: the one a Linux bench linked, copied to `.artifacts/door/shipped/`                                 |
| `mac-stories`   | the stories of the command line, `pnpm --filter @spwn/cli run test`                                                                                                |
| `mac-native`    | `cargo test` of the door, the page Spwn Next ships, built, then `cargo test` of `app/desktop/native`, which builds the menu bar's Swift                            |
| `mac-menubar`   | `swift run -c release menubar-stories`: the panel's stories and its placements under its item                                                                      |

The door a Mac links with Apple's linker is not the one that ships: that one is linked on a Linux bench, against the list of calls in `native/door/darwin/libSystem.tbd`. So `mac-door` loads the bench's: `make door` there leaves it in `.artifacts/door/shipped/` beside its `sha256` and `tree`, the name git gives `native/door` at the commit it was built from (`uncommitted` when the bench's `native/door` differed from it), and the folder is copied to the same path of the VM's clone. The target refuses a folder that is missing, a `native/door` in the clone that differs from its commit, a door built from another `native/door` than the clone holds, and a door that is the Mac's own.

### Where it runs

On a throwaway macOS VM, never on a Mac a person uses, which the target refuses, once per batch of merges and before a phase ends. The VM holds Go, Node with corepack, the Bun `.bun-version` pins (under `~/.local/opt/bun/<version>/`, put first on the PATH), Rust and Xcode's command line tools, and no access to GitHub, so the tree arrives as a git bundle. On a build VM of 6 processors the Go tests take about 3 minutes and the stories half a minute; cargo and Swift take under a minute each once their dependencies are built.

```sh
git bundle create mac.bundle <a commit the VM holds>..<branch>     # on the Mac that holds the branch, copied to the VM
zsh -l                                                              # on the VM: a login shell puts Homebrew's tools on the PATH
mkdir -p ~/.local/bin && corepack enable --install-directory ~/.local/bin pnpm && export PATH=~/.local/bin:$PATH
git fetch mac.bundle <branch>:<branch> && git checkout <branch>     # in a clone of the repository
pnpm install --frozen-lockfile
scp -r <bench>:<clone>/.artifacts/door/shipped .artifacts/door/     # the door that ships, from the bench where make door ran, through a host that reaches both
make -k mac
```

The `pnpm` on the PATH is corepack's, which serves the version `package.json` pins: another major, as Homebrew's, downloads that version through `devEngines` and rewrites `pnpm-lock.yaml` on its way.

### What it leaves

What the suites build goes under `.artifacts/`, and the `gen/` that Tauri writes beside the native part is removed. No suite reaches the home of the account it runs in: the Go tests and the stories run in folders of their own, the keychain's test makes its keychain there and deletes it with the search list left as it was, and the confined test runs only what the sandbox refuses.

A machine in a proof is a stand-in: the released Spwn's two programs of `core/machine/machine/specs/replaced` for the built binary, `extensiontest.NewMachine` for an extension, put `On` a fake system of `specs/systems` so that its models answer each command. No test types what a program answers (rule F-08): a program a proof makes up is a model it declares in its own folder and hands the system by `System.With`, and the proofs that still hand the kit an `Answer` for a real program are the lines of `specs/systems/typed.txt`, each with the lot that owes its models, a list that only shrinks.

## Where test-only code lives

In Go, under a folder named `specs`: the one of its owner, or the one of the root when several units share it. A TypeScript member keeps `__tests__/`. The three lines of the convention, and why Go cannot take `__tests__`, are in [the borders](../../specs/architecture/skeleton/borders.md), with the two rules that hold it: product code never imports test code, and a folder named exactly `fake` or `standin`, or a folder of Go named with a name that ends in `test` which proofs alone import, lives under a `specs`. A product folder called `latest` is left alone.

The systems a machine runs are answered in proofs by `specs/systems`: three programs so far, `git config`, `mkdir -p` and `rm -f`, on a fake Ubuntu and a fake macOS. A setting with an effect is proved by a case of `core/plugin/specs/schema/manifest.cases.yaml` that claims `settings.effect effect`: the gate runs its document through `effecttest.Run`, from `core/plugin/specs/effecttest`, where on each fake system each value set then taken back leaves what every program reads, and every file, as it was, from a fresh machine and from each ground a case of `specs/systems` lays. A proof reaches no real machine and no network: `os/exec`, `net` and `net/http` are imported by the proofs that run the built program alone, each a line of one list in the rules. Every case waits in `specs/systems/pending.txt` until a real run attests it on each system that has its program: `make systems-real SYSTEM=<system> MACHINES=<today's engine>`, by hand, a slow proof, about 11 s on Ubuntu (10 s of it to make the guest), in a throwaway guest deleted pass or fail, whose runner refuses to run anywhere but in a guest it marked, and which writes `specs/systems/attested/<system>.yaml` and rewrites a case the real system answered otherwise (`specs/systems/README.md`).
