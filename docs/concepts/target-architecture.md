# The target architecture

Spwn is being rebuilt as bricks: this page is the tree the code migrates into, the words it uses, the form of one brick, and how a thing moves in.

The tree exists today as a skeleton beside the code that runs. Nothing of today's code has moved: `apps/cli`, `packages/`, `machines/` and `catalog/` are where they were, and [Architecture](architecture.md) still describes them. One brick of the skeleton works, `primitives/board`, to show the minimal form.

## The tree

```text
product.yaml                the parts of the product and their state, and the list of zones
go.mod                      the root Go module, `spwn.sh`: the skeleton's code, and no go.work lists it

core/                       the vocabulary every contract speaks, and the machinery that derives a program from it
  call/ failure/            vocabulary: a call declared once, an error with its repair
  command/ generator/       machinery: the command and the skill derived from a declaration
primitives/                 bricks that stand alone: each needs core and no other brick
  board/                    LIVE: channels of messages in a project folder
  flow/ journal/ store/ spec/ quality/ design-system/

spaces/
  machine/                  machines, hypervisor, images, machinefile, provisioning, settings, ports, apps, accounts,
                            disk, activity, devices, awake, background, setup, permissions, overview
  agent/                    project, agents, skills, teams; a brick here may need a brick of machine/
  os/                       a README: its bricks are born with the parts being made

apps/
  spwn/                     the one program: the list of bricks it links, and the specimen binary `spwn-next`
ui/                         theme, components: what every surface is drawn with
store/                      the shelf of everything installable by name, data only
specs/architecture/skeleton/   the laws of the skeleton, as Go tests
__legacy__/                 a README until the quiet window, then today's trees, until each migrates or dies
```

Imports go one way: `core <- primitives <- spaces/machine <- spaces/agent <- spaces/os <- apps`. Two names are shared with today's code until the quiet window. `apps/zone.yaml` lists under `beside:` the folders that sit there meanwhile (`cli`, `gate`). The root `specs/` is today's suite, whose root the toolchain keeps to specification folders alone, so it is no zone yet: `product.yaml` names the folder of the laws under `laws:`.

Every folder of the skeleton is a `README.md`, whose first lines are its title and its purpose in one sentence, and a declaration:

| File           | Declares                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------- |
| `product.yaml` | the zones, and the six parts with their space, their state and where each lives                    |
| `zone.yaml`    | a zone: its purpose and the zones it imports                                                       |
| `brick.yaml`   | a brick: its purpose, its `state`, its `needs:`, and under `today:` the paths that migrate into it |

A brick is `empty` (a README and its declaration, nothing else) or `live` (it holds code). The `needs:` and `today:` of an empty brick are the plan as it stands, measured again when the brick opens.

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
| extension   | what fills a slot a brick publishes, a document first and code only when a document cannot say it    |

No zone holds extensions yet: it is born with the first one that crosses several bricks.

## The form of a brick

`primitives/board` is the reference; [its README](../../primitives/board/README.md) maps each folder.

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
  specs/<kind>/                    the proofs: every declared outcome, once
  skill/SKILL.md                   derived from the declarations
```

- **Imports go leftward only**: `contract <- domain <- application <- infrastructure <- composition`. Outside the brick, only `contract/` and `Compose` can be imported: Go's `internal/` closes the rest.
- **A call is declared once.** `contract/post.go` states the name, the summary, the example, the inputs and each way the call fails with its repair. `core/command` derives the command and its help from it, `core/generator` the skill, and a call that fails in a way it did not declare is reported as such.
- **A layer a brick does not need is absent.** An empty folder is never kept for symmetry.

## The laws

The skeleton is checked from the first day by Go tests under `specs/architecture/skeleton/`, each proved to bite on a fixture that breaks it; [their README](../../specs/architecture/skeleton/README.md) lists what each refuses.

```sh
make skeleton            # gofmt, vet, the laws, every test of the skeleton
make skeleton-build      # the specimen binary, .artifacts/go/spwn-next
make skeleton-generate   # every skill, rewritten from its declarations
```

The root module is run with `GOWORK=off`, which the targets set: the two `go.work` files list today's modules and not this one, so each side builds without the other. No existing gate runs these targets yet.

## How a thing migrates in

1. A brick opens when a product lot needs it, one brick per pull request.
2. The folders its `brick.yaml` lists under `today:` move in with `git mv`, their proofs in the same commit, byte for byte.
3. The code takes the form above; its `state` flips from `empty` to `live` in that pull request, which a person reads.
4. Its importers are rewritten in the same pull request: the old tree loses exactly what the new one gains.

Today's trees themselves move once, to `__legacy__/`, at the quiet window that follows the deletion of the old `spwn` binary; what that deletion removes is deleted, never moved.
