# Develop

How a change is made: where it goes, and the loop that carries it.

## Where a change goes

- A feature the product can lose is an extension: a folder of `extensions/`, written against `core/extension` alone, and one line of `app/extensions.go`. Copy `extensions/accounts/`.
- A noun the product cannot lose is a brick of `core/machine` or `core/agent`.
- Something that stands alone, needing the kernel and nothing else, is a primitive.
- A new concept of the API is added to `core/extension` when a living extension needs it, with `API` raised.
- A thing a machine can have is a plugin: one file of `store/plugins/`, its manifest `<name>.yaml`, which holds the keys of `core/plugin` and no other. A new key is added to `core/plugin` when a plugin needs it, with its `API` raised and every manifest carrying the new number.

## The loop

```sh
make install             # the members of the workspace
make skeleton-generate   # manifests, skills, types, displays, the references, the surfaces, the borders, from the Go
make fix                 # every fixer of the TypeScript toolchain
make skeleton            # the toolchain's gates, the programs built for macOS, every bun test
make lint                # the toolchain's gates and the programs built for macOS
make oracle-fix          # gofmt
make oracle-skeleton     # the Go oracle: gofmt, vet, the build for macOS, the rules with their fixtures, every test
```

Until their next release, `@jterrazz/typescript` 12.4.0 and `@jterrazz/test` 19.2.0 are unreleased builds of their `feat/bun-mode` branches (`cdbad656` and `4382d2f3`), which the root `package.json` takes from `.artifacts/packages/`, held by `pnpm-lock.yaml` to their sums: `make install` needs both tarballs there first, packed from those commits as `@jterrazz/typescript`'s guide `install-an-unreleased-build.md` says.

The program is being ported to TypeScript on Bun, each part of it a workspace member, on the one Bun `.bun-version` pins, which every Bun target checks first. The Go stays, frozen, as the oracle the port is held to; its gates are the `oracle-*` targets, and a change edits no `.go` file but those `specs/port/divergences.md` names.

The program ships to macOS and the benches run Linux, so `make skeleton` and `make lint` both run `make darwin`, which builds each program for darwin on arm64 and refuses one whose bundler took a file of a `specs/` folder or a `fake/` (`specs/shipped/`); `make oracle-skeleton` runs `make oracle-darwin`, which builds and vets the Go module for darwin: code that compiles on Linux alone is red on any host. What only a Mac runs, the tests of macOS, the stories there, the Rust and the Swift of the desktop, is `make mac`, on a throwaway macOS VM ([test](test.md#on-a-mac)).

What is generated is committed, and checked fresh by `make oracle-skeleton`. A unit declares its section of the configuration and is handed it: nothing reads the environment but the engine's adapter.
