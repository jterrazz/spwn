# skeleton

The rules of the skeleton, each one a border named in plain words, a check over the declarations and the code, and a fixture that proves it bites.

```sh
make oracle-skeleton-borders   # one line per rule: its verdict, its name, what it protects
make oracle-skeleton           # the same rules as tests, each fixture, and every test of the skeleton
make skeleton-generate         # the skills, the generated types and borders.md, rewritten from their sources
make oracle-rules              # the tree rules, then the code rules in golangci-lint built with them as a module plugin
```

| File                   | Holds                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<id>_<check>.go`      | one rule: its row (id, name, what it protects) and its check, as `i01_zone_order.go`                                                                                      |
| `<id>_<check>_test.go` | the fixtures of that rule, each one way to cross it                                                                                                                       |
| `rules.go`             | `Rules`: the list, family by family, and what several rules share                                                                                                         |
| `reports/<id>.txt`     | what each rule says of each of its fixtures, whole, held by `primitives/quality`                                                                                          |
| `analyzers/`           | the code rules as analyzers of `go/analysis`, one file each; `analyzers/plugin` hosts them in golangci-lint, built by `make oracle-rules`                                 |
| `baseline.txt`         | the debts the rules are still owed, one line each `<rule> <file> <count> <lot> <reason>`, which only shrinks and fails when a line is stale                               |
| `rewrites/`            | the command behind `make oracle-rules` that judges T-07 on the commits of the branch written after the rule: a golden changes only in a commit that says it was rewritten |
| `tree.go`              | how the tree is read: `product.yaml`, each `zone.yaml` and `brick.yaml`, `app/program.yaml`                                                                               |
| `picture.go`           | who may see whom, as a diagram drawn from the declarations                                                                                                                |
| `skeleton_test.go`     | the smallest tree that keeps every rule, and the tests that judge it                                                                                                      |
| `borders/`             | the command behind `make oracle-skeleton-borders`                                                                                                                         |
| `borders.md`           | generated: the rules, what five tempting crossings print, the diagram of the living bricks                                                                                |

A rule reads the border a brick declares (`needs:`, `publishes:`, `fills:`) and the code beside it, so a declaration and the code cannot disagree. Two families are judged by tests of ours where the TypeScript toolchain has no check: what a display and a host may import, and the layers inside a package.
