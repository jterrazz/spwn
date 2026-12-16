# The manual

The manual lists one page per topic. Reference pages that credit `make skeleton-generate` are snapshots from the retired Go generator at the tag `legacy-go`. Their file paths and proof names describe that tree. For current entry points see [the architecture](concepts/architecture.md) and [the test guide](guides/test.md).

| To know                                                    | Read                                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| every unit, its status and where it comes                  | [The map](reference/map.md), generated                                 |
| what the tree is, and why                                  | [The architecture](concepts/architecture.md)                           |
| what an agent is made of, and how it keeps what it learns  | [The Mind](concepts/mind.md)                                           |
| how a change is made                                       | [Develop](guides/develop.md)                                           |
| what proves a change                                       | [Test](guides/test.md)                                                 |
| how a release is signed and started                        | [Release](guides/release.md)                                           |
| how the program is configured                              | [Configuration](reference/configuration.md), generated                 |
| every command, the calls it is, and its stories            | [The commands](reference/commands.md), generated                       |
| everything an extension can give and use                   | [The API of extensions](reference/extension-api.md), generated         |
| everything a plugin can hold and declare                   | [The manifest of a plugin](reference/plugin-manifest.md), generated    |
| which extension uses which concept, which plugin which key | [The coverage of the two APIs](reference/api-coverage.md), generated   |
| every property a document supports, and the proofs it owes | [What each document supports](reference/schema-coverage.md), generated |
| every channel two builds compare, its class and its mark   | [The channels](reference/channels.md), generated                       |
