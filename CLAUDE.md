# Spwn: agent brief

Spwn is a strong core extended through one API. This file is a map, and the manual starts at [`docs/README.md`](docs/README.md): [`README.md`](README.md) says what each folder is, and [the architecture](docs/concepts/architecture.md) says why.

- **The entry point is the `Makefile`**: `make` lists every target; `make skeleton` is the proof of a change in TypeScript, `make oracle-skeleton` the proof that the frozen Go oracle, in `__legacy__/go`, still holds. What the Go generated stays as it was last written until the TypeScript generates it.
- **A feature is an extension**, in `extensions/<name>/`, written against `core/extension` and nothing else, and listed in `__legacy__/go/app/extensions.go`, the only file that names one. Copy `extensions/accounts/`.
- **A thing a machine can have is a plugin**, in `store/plugins/<name>.yaml`: a manifest of the plugin API, `core/plugin`, that may mix an app, settings and skills, never an extension. The store nests four sizes: image, plugin, plugin pack, template, each one file named by its own name. A setting that needs a procedure holds an `effect.go` in the folder beside it, `store/plugins/<name>/`, which imports `core/plugin` alone and is listed in `__legacy__/go/store/store.go`.
- **Each of the two has one API, read as a page**: [`docs/reference/extension-api.md`](docs/reference/extension-api.md) and [`docs/reference/plugin-manifest.md`](docs/reference/plugin-manifest.md), generated from the code.
- **Every unit is on the map**: [`docs/reference/map.md`](docs/reference/map.md), generated, living and outline alike.
- **The core never names an extension**, in code, in a test or in a sentence: its proofs use `extensions/example`.
- **Every unit says what it is** in a one-sentence README, with what it owns and what it never does; the rules of `__legacy__/go/specs/architecture/skeleton/` hold the borders, each with a fixture that proves it bites.
- **How the program runs is its configuration**: a unit declares its section and is handed it; nothing reads the environment but the engine's one adapter. Reference: [`docs/reference/configuration.md`](docs/reference/configuration.md), generated.
- **Comments**: none, except a detached `// value:` or `// invariant:` block.
