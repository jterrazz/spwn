# The target architecture

Spwn is being rebuilt as bricks: this page is the tree, the words it uses, the form of one brick, the borders between bricks, and the living examples that show each case.

The tree is a skeleton: every brick is declared, and a few are alive, each one the example of a case. [Architecture](architecture.md) still describes the code that runs.

## Which example shows what

| To understand                                                           | Open                                                              |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------- |
| a primitive that stands alone, with a real adapter and a fake           | `primitives/board`                                                |
| a brick with everything: a rule, a port, two adapters                   | `spaces/machine/machines`                                         |
| a call that destroys: the loss listed, the refusal without `--yes`      | `machines.delete`, in `spaces/machine/machines/contract`          |
| a call that keeps answering                                             | `machines.watch`                                                  |
| a brick that needs another, through its contract only                   | `spaces/machine/settings/internal/application/settings.go`        |
| a slot a brick publishes                                                | `spaces/machine/settings/contract/slot.go`                        |
| the slot filled by data, with no code                                   | `store/setting/timezone/entry.yaml`                               |
| the same slot filled by code, one line in the program                   | `spaces/machine/accounts`, then `apps/spwn/composition`           |
| a brick with no ceremony: the layers it does not need are absent        | `spaces/machine/accounts` (a rule and a root), `spaces/agent/agents` (no port) |
| an Agent brick over a Machine brick                                     | `spaces/agent/agents`                                             |
| entries of the store of other kinds                                     | `store/kit/web`, `store/template/blank`                           |
| a primitive in TypeScript, with the package a stranger installs alone   | `primitives/spec/package`                                         |
| types generated for the other language                                  | `primitives/board/display/contract.ts`, from `core/generator`     |
| a display that never fetches, hosted twice                              | `primitives/board/display`, `primitives/board/web`, `apps/spwn/screens` |
| the program as an explicit list of bricks and fillers                   | `apps/spwn/composition/composition.go`                            |
| the proofs of each layer                                                | any living brick: `internal/domain/*_test.go`, `ports/portstest`, `specs/` |
| a story across bricks, through the built binary                         | `apps/spwn/specs/story_test.go`                                   |
| an error with its code, its exit status and its repair                  | below, and every `contract/errors.go`                             |

Each living brick opens its README with one sentence, then the order to read it in five minutes.

An error is declared once, in the contract, and reads the same everywhere:

```text
$ spwn-next machines start dev
error: machines.already-running: dev
  the machine is running, and a running machine cannot be started
  repair: nothing to do: it is up, and `machines list` shows it
$ echo $?
2
```

With `--json` the same failure is a document on the standard output: `{"error":{"code":"machines.already-running","type":"refused","subject":"dev","when":"…","repair":"…"}}`.

## The tree

```text
product.yaml                the parts of the product and their state, and the list of zones
go.mod                      the root Go module, `spwn.sh`

core/                       the vocabulary every contract speaks, and the machinery that derives a program from it
primitives/                 bricks that stand alone: each needs core and no other brick
spaces/machine/             the bricks that build and run machines
spaces/agent/               the bricks that run agents; a brick here may need a brick of machine/
spaces/os/                  a README: its bricks are born with the parts being made

ui/                         theme, components: what every surface is drawn with
store/                      the shelf of everything installable by name: `<kind>/<name>/entry.yaml`, data only
apps/spwn/                  the one program: the list of bricks it links, its binary, its screens
specs/architecture/skeleton/   the rules of the skeleton
```

Every folder of the skeleton is a `README.md`, whose first lines are its title and its purpose in one sentence, and a declaration:

| File           | Declares                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------- |
| `product.yaml` | the zones, and the six parts with their space, their state and where each lives           |
| `zone.yaml`    | a zone: its purpose, the zones it imports, the kinds of entry it shelves                  |
| `brick.yaml`   | a brick: its purpose, its `state`, and its border: `needs:`, `publishes:`, `fills:`       |

A brick is `empty` (a README and its declaration, nothing else) or `live` (it holds code). A zone and a live brick say what they own and what they never do, under `## Owns` and `## Never`.

## The words

| Word        | Means                                                                                                |
| ----------- | ---------------------------------------------------------------------------------------------------- |
| zone        | a top-level folder with one import rule                                                              |
| space       | Machine, Agent or OS                                                                                 |
| brick       | a unit of code with a border and a declaration                                                       |
| primitive   | a brick of `primitives/`: it needs `core` alone, so it stands without any other brick                |
| part        | one of the six things the product is made of: Machines, Agents, Wiki, Specs, Design, Workflows       |
| contract    | what a brick publishes, and its only door: its calls, their documents, the ways they fail            |
| call        | one use case, named `<brick>.<verb>`, declared once; its command, its help and its skill are derived |
| domain      | a brick's values and rules, pure: no file, no clock, no port                                         |
| application | the layer that holds one use case per call, and the only one that speaks to a port                   |
| port        | an interface the application needs from outside, owned by the brick                                  |
| adapter     | one port's implementation for one technology, the `fake` of proofs among them                        |
| slot        | a place a brick publishes for others to fill, by a key the brick never names                         |
| extension   | what fills a slot: an entry of the store first, code only when data cannot say it                    |
| display     | the components of a brick, drawn from the documents of its contract; it asks for nothing             |
| host        | what shows a display and does the asking: the `web/` of a brick, a screen of the program             |

## The form of a brick

```text
<brick>/
  brick.yaml
  contract/                        the only door; imports core's vocabulary alone
  internal/
    domain/                        the rules, pure
    application/                   one use case per call
      ports/                       what the brick needs from outside, and the suite every adapter passes
    infrastructure/<technology>/   the adapters, `fake` among them
  composition.go                   `Compose`: where adapters meet ports
  specs/                           the proofs: every declared outcome, once
  skill/SKILL.md                   generated from the declarations
  display/                         the components, and `contract.ts`, generated
  web/                             the thin page that hosts the display
  package/                         what a stranger installs alone; the same folder names under `src/`
```

| Layer          | Owns                                                 | May import                                    | Never                                                     |
| -------------- | ---------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------- |
| contract       | the calls, their documents, the errors, the slots    | the vocabulary of core                        | a rule, a file, a clock, another layer                    |
| domain         | the values and the rules                             | its contract                                  | I/O of any kind, a port                                   |
| application    | one use case per call, the ports                     | contract, domain, the contracts it needs      | an adapter, the machinery of core                         |
| infrastructure | one adapter per technology, and `fake`               | the layers before it, the listed libraries    | another adapter, the composition root                     |
| composition    | `Compose`: which adapter fills which port            | everything of its brick but `fake`            | a rule, a use case                                        |
| specs          | the proofs through the derived command               | anything of its brick, `fake` included        | the `internal/` of another brick                          |
| display        | the components                                       | its own files, the generated types, `ui/`     | a request, a host, a domain                               |
| web, screens   | the asking, and the frame                            | a display, `ui/`, its own files               | a rule, a component of its own                            |

A layer a brick does not need is absent: an empty folder is never kept for symmetry.

## The borders

Every border is a rule with a name in plain words, a check, and a fixture that proves it bites. [The page of the borders](../../specs/architecture/skeleton/borders.md) is generated from them: the list of rules with what each protects, what five tempting crossings print, and the picture of who may see whom among the living bricks.

```sh
make skeleton-borders    # one line per rule: its verdict, its name, what it protects
make skeleton            # gofmt, vet, the rules with every fixture, every test of the skeleton
make skeleton-generate   # the skills, the generated types and the page of the borders
make skeleton-build      # the specimen binary, .artifacts/go/spwn-next
```

Where a thing a feature touches lives, one home each:

| A feature touches               | It lives in                                                        |
| ------------------------------- | ------------------------------------------------------------------ |
| a rule                          | `<brick>/internal/domain`                                          |
| a call, its errors              | `<brick>/contract`                                                 |
| a use case                      | `<brick>/internal/application`                                     |
| what is kept, a technology      | `<brick>/internal/infrastructure/<technology>`, behind a port      |
| a command, its help             | nowhere: derived by `core/command` from the contract               |
| the skill an agent reads        | nowhere: generated into `<brick>/skill`                            |
| a component                     | `<brick>/display`, or `ui/components` when it names no product noun |
| a page, a screen                | `<brick>/web`, `apps/spwn/screens`                                 |
| an entry installable by name    | `store/<kind>/<name>`                                              |
| which bricks and fillers ship   | `apps/spwn/composition`                                            |
| a proof                         | beside what it proves: the domain's test, `portstest`, `specs/`    |

The root module is run with `GOWORK=off`, which the targets set, and no existing gate runs these targets yet. The TypeScript members (`primitives/*/package`, `primitives/*/web`) are members of the pnpm workspace and are judged by the repository's own `make lint`.

## Migration

This section is the only one that speaks of the code the skeleton replaces. [`__legacy__/MIGRATION.md`](../../__legacy__/MIGRATION.md) maps each path of it to the brick that will own it, and nothing in the new tree points back.

1. A brick opens when a product lot needs it, one brick per pull request.
2. The paths the map gives it move in with `git mv`, their proofs in the same commit, and their rows leave the map.
3. The code takes the form above; its `state` flips from `empty` to `live` in that pull request, which a person reads.
4. Its importers are rewritten in the same pull request: the old tree loses exactly what the new one gains.

The old trees themselves move once, to `__legacy__/`, at the quiet window that follows the deletion of the old `spwn` binary; `__legacy__/move.sh` is that move.
