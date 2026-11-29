# spwn

A strong core, extended through one API.

| Folder        | Is                                                                                            |
| ------------- | --------------------------------------------------------------------------------------------- |
| `core/`       | what the product is with nothing added: the kernel, the two APIs, the Machine and Agent cores |
| `extensions/` | everything the product can lose, each a folder that gives the core one value                  |
| `primitives/` | bricks that stand alone, needing the kernel and nothing else                                  |
| `apps/`       | the one program, `spwn/`, with a folder per face, and the tools shipped beside it             |
| `ui/`         | what every surface is drawn with                                                              |
| `store/`      | everything installable by name, as data, one folder per kind; a plugin is a manifest          |
| `specs/`      | the rules of the tree, and the proofs that cross units                                        |
| `docs/`       | the manual: [the architecture](docs/concepts/architecture.md)                                 |

Every unit is a folder, and [the map](docs/reference/map.md) lists them all: a `living` unit holds code that builds and is proved, an `outline` holds its README and its declaration, with the names of what it will give.

```sh
make skeleton           # gofmt, vet, the rules, every test, the deletion of each living extension
make skeleton-borders   # every border, its verdict, what it protects
make skeleton-build     # .artifacts/go/spwn
```

Start with [the map](docs/reference/map.md), then [`core/extension/extension.go`](core/extension/extension.go) and [`extensions/accounts/extension.go`](extensions/accounts/extension.go).

What can be added is two closed lists, each a page generated from the code: [the API of extensions](docs/reference/extension-api.md), and [the manifest of a plugin](docs/reference/plugin-manifest.md).
