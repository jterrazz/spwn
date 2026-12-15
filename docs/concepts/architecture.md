# The architecture

Spwn is a strong core extended through one API: the core is what the product is with nothing added, an extension adds a feature of the program, and what a machine can have is a plugin of the store.

Every unit, living or outline, is listed in [the map](../reference/map.md), generated.

```text
app/ ── extensions.go ── the only file that names an extension
    │
    ├── extensions/   accounts · storage · activity · ports · awake · automations · servers
    │        │  a FEATURE each; imports core/extension, the standard library, itself
    │        ▼
    ├── core/extension    THE API: Extension{Grants, Kinds, Calls, Keys, Pages, Checks, Jobs, Histories, Configuration}
    │        ▲  the core's own bricks give through it too

    ├── core/machine      THE MACHINE SPACE: machine · setting · machinefile · overview
    ├── core/engine       THE ENGINE, under the spaces: engine · permissions, and eight outlines; it names no brick of a space
    ├── core/kernel       call · failure · confirmation · configuration · effect · schema · command · generator
    ├── core/plugin       THE API OF A PLUGIN: Document{app, settings, skills, service, permissions, requires, provides, internal}, Effect
    │        ▲  a plugin is a manifest of it; store.go lists the few that hold an effect, written with it alone
    ├── store/            images · plugins · packs · templates: four sizes that nest, each one file
    ├── primitives/       journal · library · quality       (stand alone: the kernel and nothing else)
    └── __drafts__/       the Agent and OS spaces, kept to migrate later: read by nothing
```

## The engine, under the three spaces

The core is four parts: the kernel, the two APIs, the engine, and the three spaces. The engine, `core/engine`, is what belongs to the Mac the program runs on, whatever the space: the holding of every part, the permissions, the devices it paired with, its secrets, its memory, what needs its owner, and the one door to each real system. It names no brick of a space and no extension, and it composes whole with none. The spaces stand on it, and one file hands it their bricks, `__legacy__/go/core/core.go`, which is what a program composes.

## The three spaces

The product is three spaces, Machine, Agent and OS, and each is a zone of the core or drafted. Beta 1.0 is the Machine domain alone, so only Machine is a zone, `core/machine`; Agent and OS are declared `drafted` in `product.yaml`, their outlines and, from GO-DELETE, their Go kept in [the drafts](../../__drafts__/README.md) to migrate later into `core/agent` and `core/os`. The spaces lean one way: Agent may lean on Machine, OS on both, never the reverse.

An extension says which space it adds a capability to, by `Space` in its value, and [the map](../reference/map.md) shows it as a column.

## Extension or plugin

Does it add a capability to spwn? It is an extension: `accounts`, `storage`, `ports`. Is it something a machine can have? It is a plugin of the store: `git`, `zed`, `agent-browser`, `git-signing`. The table of the border is in [the map](../reference/map.md) and in `__legacy__/go/specs/architecture/skeleton/borders.md`, and two rules hold it: an extension never has the name of a plugin, and a plugin never imports the API of extensions.

Each has one API, and each API is read as one page generated from its code. An extension is a value, `extension.Extension`, each field a concept: [the API of extensions](../reference/extension-api.md). A plugin is a manifest, described once by `plugin.Document`, each key a contribution point: [the manifest of a plugin](../reference/plugin-manifest.md). Nothing else can be given or declared: an extension imports `core/extension` alone, the code of a plugin `core/plugin` alone, and a manifest holds no key its API does not have.

## A document is described once

A file a person writes is described in one place, with `core/kernel/schema`, and nothing about it is said a second time. The reading, the refusals, the page of the manual, the JSON Schema an editor uses and the list of what is supported are all derived from that description. The manifest of a plugin is the first document on it; the Machinefile is next.

- **A file says its kind, and no number.** One shape per kind is read. A file that does not fit is refused, every fault at once, each with its file, its line, its column, the nearest key and the page of the document. Spwn never rewrites a file of its owner: the sentence says what to change by hand.
- **What is supported is a list.** Each property of a description is a row of [what each document supports](../reference/schema-coverage.md), with the proofs its shape owes. A proof is a case, or a line of a pending list that only shrinks; a proof that is neither fails the gate. A proof that needs a real system, `effect`, is pending for every property until a case can run on one.
- **What is derived is checked by a stranger.** The generated JSON Schema is held against a judge that knows nothing of the reading, on every case and every manifest of the store.
- **Nothing names an old shape.** A key a document does not have is refused as any unknown key, by its name and the nearest one; no description, no reading and no hint keeps a key that is gone.

Two things stand on it and are outlines. Between two devices, `core/kernel/channel`: each channel carries a mark taken from its descriptions, so two Macs on different builds keep talking where they agree and switch off the one channel that differs. For what the engine remembers, `core/engine/memory`: one embedded database file whose rows are described documents, of one shape before V1, stamped in the file, and a memory of any other shape is refused rather than brought forward.

## To understand X, open Y

| To understand                             | Open                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| the whole API                             | `__legacy__/go/core/extension/extension.go`                            |
| the whole manifest of a plugin            | `__legacy__/go/core/plugin/manifest.go`                                |
| how a document is described and refused   | `core/kernel/schema/README.md`                                         |
| what the program asks of its Mac          | `__legacy__/go/core/engine/permissions/composition.go`                 |
| what an extension looks like              | `__legacy__/go/extensions/accounts/extension.go`                       |
| the same form on another shape            | `__legacy__/go/extensions/storage/extension.go`                        |
| an extension on the clock, with a history | `__legacy__/go/extensions/activity/extension.go`                       |
| which extension uses which concept        | `docs/reference/api-coverage.md`, generated                            |
| a plugin of the store with an effect      | `store/plugins/git-signing/`, then `__legacy__/go/store/store.go`      |
| where the core honours the API            | `__legacy__/go/core/engine/engine/composition.go`                      |
| where the spaces are handed to the engine | `__legacy__/go/core/core.go`                                           |
| the core using its own API                | `__legacy__/go/core/machine/overview/composition.go`                   |
| what the core refuses, and when           | `__legacy__/go/core/engine/host/host.go`                               |
| what every extension must pass            | `__legacy__/go/core/engine/specs/extensiontest/conforms.go`            |
| what the program is                       | `__legacy__/go/app/extensions.go`, then `__legacy__/go/app/program.go` |
| a face that names nothing                 | `app/desktop/src/infrastructure/inbound/window/`                       |
| what only the assembly can prove          | `__legacy__/go/app/specs/`                                             |
| how the program is configured             | `docs/reference/configuration.md`, generated                           |
| every border and what crossing it prints  | `__legacy__/go/specs/architecture/skeleton/borders.md`, generated      |

## The API

| Concept         | An extension gives                                                 | Example                                      |
| --------------- | ------------------------------------------------------------------ | -------------------------------------------- |
| `Call`          | one declared act on a machine                                      | `accounts.sign-in`, `storage.free`           |
| `Page`          | a place on every machine: a pattern, a call, blocks or code        | `sign-ins`, `storage`; the core's `overview` |
| `Key`           | a key of a Machinefile and its plan, as steps the core runs        | `signins`, `storage`                         |
| `Check`         | what is wrong on a machine, with the repair                        | `expired`, `nearly-full`                     |
| `Job`           | what the core does again for a machine on its clock, told the time | `sample`, of `activity`                      |
| `History`       | documents the core keeps for it, per machine, bounded              | `samples`, of `activity`                     |
| `Kind`          | a kind of store entry, and the entries it ships                    | `sign-in`: `gh`, `npm`                       |
| `Configuration` | its section of how the program runs                                | `storage.images`, `storage.nearly-full`      |
| `Grant`         | what it reaches beyond documents                                   | `run-on-machine`, `host-files`               |

Its exported surface is `core/extension/api.txt`, generated and committed: a change of it shows in that file, and fails until `make generate` writes it again. The sha256 of that file is the build's mark (`core/extension/mark.generated.ts`): the window hands it to `engine.judge` first, and an engine of another mark is of another build, of which nothing is read.

Every concept is used by at least one living extension, the specimen of the proofs not counting: [the coverage](../reference/api-coverage.md), generated, is the table, and `TestEveryConceptOfTheAPIIsUsedByALivingExtension` fails on a concept nothing uses. `Job` and `History` entered the API with `activity`, the extension that needed them. A page is blocks, drawn from a document a presenter of `page/` answers, or code, a file of `display/`; the line a page says of a machine is its `Brief`.

## The authoring form

An extension is a typed value. The alternative is a function that registers into a host. Both, side by side:

```go
func Extension() extension.Extension {
	return extension.Extension{
		Name:   "storage",
		Grants: []extension.Grant{extension.RunOnMachine, extension.HostFiles},
		Calls:  []extension.Call{extension.Bind(contract.UsageOf, disk.Usage)},
		Tabs:   []extension.Tab{{ID: "storage", Title: "Storage", Answers: contract.UsageOf.Name, Display: "storage"}},
	}
}
```

```go
func Register(host extension.Host) {
	host.Grant(extension.RunOnMachine, extension.HostFiles)
	host.Call(contract.UsageOf, disk.Usage)
	host.Tab("storage", "Storage", contract.UsageOf.Name, "storage")
}
```

The value is what the tree holds: it can be read, compared, validated whole before anything runs, printed as a manifest, and it cannot act while it is declared. The function reads as well and can branch, which is the reason it was not taken.

## Four tests of what a unit is

- **Core**: the program composes and passes its proofs with no extension. `TestTheCoreComposesWithNoExtension`.
- **Extension**: its folder and its line can be deleted, and nothing written by hand in the core, the primitives, ui or the hosts changes. `TestEveryExtensionCanBeDeleted`, once per living extension and once for all.
- **Plugin**: its folder can be deleted, and with an effect its line of `__legacy__/go/store/store.go`, with the same empty diff. `TestEveryEffectOfAPluginCanBeDeleted`.
- **Primitive**: it needs the kernel and no other brick. The rule "a primitive needs no brick".

## Configuration, setting, key

- **Configuration** is how the PROGRAM runs. Each unit declares its section; the engine reads everything once, from the defaults, `configuration.yaml`, then the environment, in one adapter; each unit is handed its own section. A host reads it through `configuration.show`, where a secret says only that it is set.
- **Setting** is a state of the owner's MACHINE. It is a plugin of the store, never given by an extension.
- **Machinefile key** is what a machine SHOULD be.

A configuration key that takes the name of a setting or a key is refused.

## What breaks if you cross a border

`__legacy__/go/specs/architecture/skeleton/borders.md` prints, from the real rules run on a tree with one thing wrong, what each crossing says. Those rules are the frozen Go's and are retired with it in `__legacy__/go`; the TypeScript rules of `specs/architecture/` hold the root.

## For the owner to judge

- [ ] The authoring form: the typed value above, against `func(Host)`.
- [ ] `setting`, `app`, `permissions` as bricks of the core, not extensions.
- [ ] `Location` (where images live) kept as a contract inside `storage`, not a concept of the API, until a second place is asked for.
- [ ] The manifest `extension.yaml` generated from the value, never written.
- [ ] The names `core/kernel` and `core/machine`.
- [ ] The zone order: `core/extension` below `core/machine`, so the core gives through its own API.
- [ ] Configuration as typed sections, one per unit, declared by struct tags and read once by the engine. Rejected: one central typed configuration, as in an application with one composition root, because every extension added would edit the core's type, and the deletion test would fail.
- [ ] A machine argument first on every call of an extension (`accounts list dev`).
