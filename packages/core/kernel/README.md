# packages/core/kernel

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
| How a command is shown                 | [Program](program/README.md)                                                                 |
| How a unit runs                        | [Configuration](configuration/README.md)                                                     |
| A reference derived from a declaration | [Generator](generator/README.md)                                                             |

## Owns

- The vocabulary a unit uses to describe itself.
- The machinery that turns descriptions into commands and generated documents.

## Never

- Imports another product zone. See [the zone declaration](zone.yaml).
- Puts a particular machine, extension or store entry in a shared contract.
- Chooses which units ship. The [program](../../../apps/README.md) composes them.

## Which parts can a contract import?

Contracts, domains and applications can import the vocabulary. Reserve
[commands](command/README.md) and [generators](generator/README.md) for
adapters, programs and tests. The [import rules](../../../specs/architecture/__setup__/rules/layers.ts)
check this boundary. Keep document rules with the unit that owns the
document and file, process, socket and environment access in adapters.

Describe confirmation, repeated answers and possible failures on the call.
Declare writes on each step or explain why they cannot be listed. Keep
privacy flags with the configuration defaults. Resolution can use a file
and then supplied environment values. The engine supplies no environment
overrides. Keep raw values out of output. [Screening](secret/README.md)
can miss private text.
