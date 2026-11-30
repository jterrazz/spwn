# Test

What proves a change: the rules that read the tree, and the proofs that build the program and run it.

## The rules

A rule is one file of `specs/architecture/skeleton/`, named by its id, as `i01_zone_order.go`: its row (the id, its name in plain words, what it protects) and its check. `rules.go` lists them, family by family. Its fixtures are the file of the same name ending in `_test.go`: the smallest sound tree with one thing wrong, refused by that rule. What the rule says of each is kept whole in `reports/<id>.txt` and compared line for line; `make skeleton-generate` writes the reports again, so a changed sentence is a diff a reader sees. A rule with no fixture fails the suite. The engine that holds them is `primitives/quality`.

## The proofs

- **The specs of a unit** state every declared outcome of every call, once, with exact streams: `specs/` in each brick and each extension.
- **The conformance suite**, `core/engine/specs/extensiontest`, is run by the specs of every extension: what passes it can be held by the core.
- **The proofs of the assembly**, `app/specs/`, are the only ones no brick can hold: the three below.
- **The deletion test**, `app/specs/deletion_test.go`, copies the tree, deletes each extension and its line, regenerates, builds, runs the proofs of the core, and compares every file written by hand.
- **The coverage test**, `TestEveryConceptOfTheAPIIsUsedByALivingExtension`, fails when a concept of the API is used by no living extension; `TestEveryContributionPointIsUsedByAPluginOfTheStore` does the same for the keys of the manifest of a plugin. Both tables are `docs/reference/api-coverage.md`, generated.
- **The cases of a document**, `<unit>/specs/schema/<name>.cases.yaml`: each is a small document, the exact refusals it is read with, and the proofs it claims. Four rules hold them: every proof a property owes is a case or a line of `pending.txt`; a case and a line name a proof the document owes; the pending list only shrinks; a case exercises what it claims. The table is `docs/reference/schema-coverage.md`, generated.
- **The proofs on a system**: a case of a document claims the `effect` of a property with `proves: ['<path> effect']`, and the gate runs the case's document through the `Effects` of the document in `specs/architecture/skeleton/documents.go`, the one run on fake systems. It proves the effect only when `schema.Bites` sees it bite: green on the document, red with the property taken out, red again with each word or yes-or-no written there swapped. While no run is handed in, an `effect` claimed is refused. The fixtures of the rule "a case proves what it claims" show each refusal.
- **The agreement test**, `TestTheGeneratedSchemaAgreesWithTheReading`, holds the generated JSON Schema of a document against a judge that knows nothing of the reading and was not written here, the JSON Schema 2020-12 validator `github.com/santhosh-tekuri/jsonschema/v6`, on every case and every manifest of the store; a generated schema that is no valid JSON Schema fails it.
- **The wire test**, `app/specs/wire_test.go`, proves the documents of the core are the same bytes with no extension and with all.
- **The story**, `app/specs/story_test.go`, crosses the program through the built binary, its engine opened as Spwn Next opens it, its stdin held by `held` in `app/specs/held_test.go`; every run goes through `told` in `app/specs/home_test.go`, the one helper that hands a run its home and refuses an environment that leads out of it; `TestEveryRunOfTheProgramIsTold` refuses a process started by any other function of `app/specs`, and the built program handed to anything but `told`.
- **The stories of the command line**, `app/cli/specs/stories/`, are documents of `@jterrazz/test` that the cli specification runs on the built binary, in the workspace member `app/cli`: `make test` runs them, `make skeleton` does not, and a run of no story fails; `app/cli/specs/runner_test.go` refuses a story that names an environment of its own and code beside the runner ([ADR-002](../decisions/002-the-stories-of-the-command-line-run-on-the-cli-specification.md)). A story whose ground holds the fixture `open` runs each command with an engine open in its home, through the stand-in of Spwn Next the runner writes.
- **The engine's life**, `app/specs/engine_test.go`, each run through `told`: the engine dies with the process that holds its stdin, ends when its stdin closes, ends on SIGTERM, refuses a second engine on its socket, never takes a socket that answers or anything at its place that is no socket, takes no place from a variable, refuses an unclean home, a folder of its state that is a link, a file or not its owner's alone at 0700, a root of state that is a link, and a lock that is a link or a hard link, each leaving the released Spwn's state unchanged to the byte, and binds 0600 in a folder 0700.
- **The footprint story**, in the same file: in a home seeded with the released Spwn's whole tree, `specs/systems/released`, its socket answering, the engine is opened, asked, killed with no word, opened again and closed; every path is listed before and after, and the story fails on a seeded path whose bytes or time of change moved, or on a new path outside the four `spwn-next` folders.

## Run them

```sh
make skeleton           # all of the above
make skeleton-borders   # one line per rule and per proof, with its verdict
make test               # the Go module, then each TypeScript member
```

A machine in a proof is a stand-in: `core/machine/machine/specs/standin` for the built binary, `extensiontest.NewMachine` for an extension, put `On` a fake system of `specs/systems` so that its models answer each command. No test types what a program answers (rule F-08): the proofs that still hand the kit an `Answer` are the lines of `specs/systems/typed.txt`, which only shrinks.

## Where test-only code lives

In Go, under a folder named `specs`: the one of its owner, or the one of the root when several units share it. A TypeScript member keeps `__tests__/`. The three lines of the convention, and why Go cannot take `__tests__`, are in [the borders](../../specs/architecture/skeleton/borders.md), with the two rules that hold it: product code never imports test code, and a folder named exactly `fake` or `standin`, or a folder of Go named with a name that ends in `test` which proofs alone import, lives under a `specs`. A product folder called `latest` is left alone.

The systems a machine runs are answered in proofs by `specs/systems`: three programs so far, `git config`, `mkdir -p` and `rm -f`, on a fake Ubuntu and a fake macOS. A setting with an effect is proved by a case of `core/plugin/specs/schema/manifest.cases.yaml` that claims `settings.effect effect`: the gate runs its document through `effecttest.Run`, from `core/plugin/specs/effecttest`, where on each fake system each value set then taken back leaves what every program reads, and every file, as it was, from a fresh machine and from each ground a case of `specs/systems` lays. A proof reaches no real machine and no network: `os/exec`, `net` and `net/http` are imported by the proofs that run the built program alone, each a line of one list in the rules. Every case waits in `specs/systems/pending.txt` until a real run attests it on each system that has its program: `make systems-real SYSTEM=<system> MACHINES=<today's engine>`, by hand, a slow proof, about 11 s on Ubuntu (10 s of it to make the guest), in a throwaway guest deleted pass or fail, whose runner refuses to run anywhere but in a guest it marked, and which writes `specs/systems/attested/<system>.yaml` and rewrites a case the real system answered otherwise (`specs/systems/README.md`).
