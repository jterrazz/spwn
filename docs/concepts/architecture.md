# The architecture

Spwn is a strong core extended through one API: the core is what the product is with nothing added, an extension adds a feature of the program, and what a machine can have is a plugin of the store.

Every unit, living or outline, is listed in [the map](../reference/map.md), generated.

```text
apps/spwn ── extensions.go ── the only file that names an extension
    │
    ├── extensions/   accounts · storage · activity · ports · awake · background · devices
    │        │  a FEATURE each; imports core/extension, the standard library, itself
    │        ▼
    ├── core/extension    THE API: Extension{Grants, Kinds, Calls, Keys, Tabs, Checks, Glances, Jobs, Histories, Configuration}
    │        ▲  the core's own bricks give through it too
    ├── core/machine      machine · setting · machinefile · overview · engine
    ├── core/agent        agent
    ├── core/kernel       call · failure · confirmation · configuration · effect · command · generator
    ├── core/plugin       THE API OF A PLUGIN: Manifest{app, settings, skills, requires, provides, internal}, Effect
    │        ▲  a plugin is a manifest of it; store.go lists the few that hold an effect, written with it alone
    ├── store/            images · plugins · kits · templates: four sizes that nest, each a document
    │
    └── primitives/       board · spec       (stand alone: the kernel and nothing else)
```

## Extension or plugin

Does it add a capability to spwn? It is an extension: `accounts`, `storage`, `ports`. Is it something a machine can have? It is a plugin of the store: `git`, `zed`, `agent-browser`, `git-signing`. The table of the border is in [the map](../reference/map.md) and in `specs/architecture/skeleton/borders.md`, and two rules hold it: an extension never has the name of a plugin, and a plugin never imports the API of extensions.

Each has one API, and each API is read as one page generated from its code. An extension is a value, `extension.Extension`, each field a concept: [the API of extensions](../reference/extension-api.md). A plugin is a manifest, `plugin.Manifest`, each key a contribution point, with a number on its first line: [the manifest of a plugin](../reference/plugin-manifest.md). Nothing else can be given or declared: an extension imports `core/extension` alone, the code of a plugin `core/plugin` alone, and a manifest holds no key its API does not have.

## To understand X, open Y

| To understand                             | Open                                                |
| ----------------------------------------- | --------------------------------------------------- |
| the whole API                             | `core/extension/extension.go`                       |
| the whole manifest of a plugin            | `core/plugin/manifest.go`                           |
| what an extension looks like              | `extensions/accounts/extension.go`                  |
| the same form on another shape            | `extensions/storage/extension.go`                   |
| an extension on the clock, with a history | `extensions/activity/extension.go`                  |
| which extension uses which concept        | `docs/reference/api-coverage.md`, generated         |
| a plugin of the store with an effect      | `store/plugins/git-signing/`, then `store/store.go` |
| where the core honours the API            | `core/machine/engine/composition.go`                |
| the core using its own API                | `core/machine/overview/composition.go`              |
| what the core refuses, and when           | `core/extension/host/host.go`                       |
| what every extension must pass            | `core/extension/extensiontest/conforms.go`          |
| what a program is                         | `apps/spwn/extensions.go`, then `program.go`        |
| a host that names nothing                 | `apps/spwn/window/src/window.ts`                    |
| how the program is configured             | `docs/reference/configuration.md`, generated        |
| every border and what crossing it prints  | `specs/architecture/skeleton/borders.md`, generated |

## The API

| Concept         | An extension gives                                                 | Example                                      |
| --------------- | ------------------------------------------------------------------ | -------------------------------------------- |
| `Call`          | one declared act on a machine                                      | `accounts.sign-in`, `storage.free`           |
| `Tab`           | a place on every machine: a call and the name of a display         | `sign-ins`, `storage`; the core's `overview` |
| `Key`           | a key of a Machinefile and its plan, as steps the core runs        | `signins`, `storage`                         |
| `Check`         | what is wrong on a machine, with the repair                        | `expired`, `nearly-full`                     |
| `Glance`        | one line the menu bar says of a machine                            | `busy`, of `activity`                        |
| `Job`           | what the core does again for a machine on its clock, told the time | `sample`, of `activity`                      |
| `History`       | documents the core keeps for it, per machine, bounded              | `samples`, of `activity`                     |
| `Kind`          | a kind of store entry, and the entries it ships                    | `sign-in`: `gh`, `npm`                       |
| `Configuration` | its section of how the program runs                                | `storage.images`, `storage.nearly-full`      |
| `Grant`         | what it reaches beyond documents                                   | `run-on-machine`, `host-files`               |

Its exported surface is `core/extension/api.txt`, generated and committed: a change of it without `API` raised fails.

Every concept is used by at least one living extension, the specimen of the proofs not counting: [the coverage](../reference/api-coverage.md), generated, is the table, and `TestEveryConceptOfTheAPIIsUsedByALivingExtension` fails on a concept nothing uses. `Glance`, `Job` and `History` entered the API with `activity`, the extension that needed them.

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
- **Plugin**: its folder can be deleted, and with an effect its line of `store/store.go`, with the same empty diff. `TestEveryEffectOfAPluginCanBeDeleted`.
- **Primitive**: it needs the kernel and no other brick. The rule "a primitive needs no brick".

## Configuration, setting, key

- **Configuration** is how the PROGRAM runs. Each unit declares its section; the engine reads everything once, from the defaults, `configuration.yaml`, then the environment, in one adapter; each unit is handed its own section. A host reads it through `engine.configuration`, where a secret says only that it is set.
- **Setting** is a state of the owner's MACHINE. It is a plugin of the store, never given by an extension.
- **Machinefile key** is what a machine SHOULD be.

A configuration key that takes the name of a setting or a key is refused.

## What breaks if you cross a border

`specs/architecture/skeleton/borders.md` prints, from the real rules run on a tree with one thing wrong, what each crossing says. `make skeleton-borders` gives the verdict of every rule and every proof on the repository.

## For the owner to judge

- [ ] The authoring form: the typed value above, against `func(Host)`.
- [ ] `setting`, `app`, `permissions` as bricks of the core, not extensions.
- [ ] `Location` (where images live) kept as a contract inside `storage`, not a concept of the API, until a second place is asked for.
- [ ] The manifest `extension.yaml` generated from the value, never written.
- [ ] The names `core/kernel` and `core/machine`.
- [ ] The zone order: `core/extension` below `core/machine`, so the core gives through its own API.
- [ ] Configuration as typed sections, one per unit, declared by struct tags and read once by the engine. Rejected: one central typed configuration, as in an application with one composition root, because every extension added would edit the core's type, and the deletion test would fail.
- [ ] A machine argument first on every call of an extension (`accounts list dev`).
