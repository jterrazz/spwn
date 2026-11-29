# spwn

A strong core, extended through one API.

| Folder        | Is                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------- |
| `core/`       | what the product is with nothing added: the kernel, the API, the Machine and Agent cores |
| `extensions/` | everything the product can lose, each a folder that gives the core one value             |
| `primitives/` | bricks that stand alone, needing the kernel and nothing else                             |
| `apps/spwn/`  | the one program: the core, its primitives, and `extensions.go`, the list                 |
| `ui/`         | what every surface is drawn with                                                         |
| `store/`      | everything installable by name, as data                                                  |
| `specs/`      | the rules of the tree, each with the fixtures that prove it bites                        |
| `docs/`       | the manual: [the architecture](docs/concepts/target-architecture.md)                     |

```sh
make skeleton           # gofmt, vet, the rules, every test, the deletion of each extension
make skeleton-borders   # every border, its verdict, what it protects
make skeleton-build     # .artifacts/go/spwn-next
```

Start with [`core/extension/extension.go`](core/extension/extension.go), then [`extensions/accounts/extension.go`](extensions/accounts/extension.go).
