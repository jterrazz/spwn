# core/kernel

The vocabulary every contract speaks and the machinery that derives a program from it, with no product noun.

| To work on                             | Read                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------- |
| A request and its answer               | [Call](call/README.md), [confirmation](confirmation/README.md), [failure](failure/README.md) |
| The words a person types               | [Command](command/README.md)                                                                 |
| A file or a stored document            | [Schema](schema/README.md), [record](record/README.md)                                       |
| A value that must stay private         | [Secret](secret/README.md)                                                                   |
| A change a person can inspect          | [Step](step/README.md)                                                                       |
| What a face draws                      | [Page](page/README.md)                                                                       |
| What two engines can exchange          | [Channel](channel/README.md)                                                                 |
| How a unit runs                        | [Configuration](configuration/README.md)                                                     |
| A reference derived from a declaration | [Generator](generator/README.md)                                                             |

## Owns

- The vocabulary a unit uses to describe itself.
- The machinery that turns descriptions into commands and generated documents.

## Never

- Imports another product zone. See [the zone declaration](zone.yaml).
- Puts a particular machine, extension or store entry in a shared contract.
