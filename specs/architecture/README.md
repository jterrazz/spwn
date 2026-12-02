# architecture

The rules of the tree, each a border with the fixtures that prove it bites, and the pages generated from them.

The Go rules are in [`skeleton/`](skeleton/README.md), the oracle the port is held to: what they print is [the borders](skeleton/borders.md), and what they list is [the map](../../docs/reference/map.md).

The rules on the TypeScript are the I rules and V-01, ported under the same ids and names onto the import graph the TypeScript compiler's parser reads, and the port's own from I-22 on:

| Folder                  | Holds                                                                                                                                                                                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `__setup__/`            | the engine: the tree read from its declarations, the workspace's members and their exports, the graph of each file, and one module per family of rules                                                                                                                        |
| `__setup__/layers.ts`   | the layers of a brick (I-05, I-08), which the toolchain's layer map holds on each zone's `studio.config.ts`                                                                                                                                                                   |
| `__fixtures__/sound.ts` | the smallest tree that keeps every rule                                                                                                                                                                                                                                       |
| `bites/`                | every fixture of every rule, a sound tree with one thing wrong, and the exact lines the rule says of it                                                                                                                                                                       |
| `graph/`                | what the graph reads: every form of an import, an import of a value, the exports of a member                                                                                                                                                                                  |
| `layers/`               | the toolchain's layers of a brick, held to the oracle's I-05 and I-08 fixtures                                                                                                                                                                                                |
| `rules/`                | the repository judged as it stands, the layer map each zone declares, and the baseline                                                                                                                                                                                        |
| `baseline.txt`          | the debts the rules are still owed, one line each `<rule> <file> <count> <lot> <reason>`, which only shrinks and fails when a line is stale                                                                                                                                   |
| `ceilings/`             | the ratchet: every count of `ceilings.txt` measured on the tree, held exactly and never moved the wrong way from the base branch                                                                                                                                              |
| `ceilings.txt`          | the ratchet's counts, one line each `<name> <ceiling\|floor> <count>`: every pending or debt list, a stories list with the lines a not-open run alone stands for, each baseline's crossings, the extension API's number, and the port's untranslated tests and compared calls |

What each port rule judges that its Go rule did not is in [the divergences](../port/divergences.md).
