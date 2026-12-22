# The manual

Start with the task you want to finish or the part of Spwn you want to understand.

| I want to                  | Read in order                                                                                   |
| -------------------------- | ----------------------------------------------------------------------------------------------- |
| Use Spwn on a Mac          | [Inspect a machine](start/inspect-a-machine.md), [approve a change](guides/approve-a-change.md) |
| Change Spwn                | [Architecture](concepts/architecture.md), [develop](guides/develop.md), [test](guides/test.md)  |
| Prepare a build for others | [Trust boundaries](concepts/trust.md), [release](guides/release.md)                             |

## Start

[Inspect a machine](start/inspect-a-machine.md) takes you from the installed app to a plan you can read.

## Guides

| How do I                                                  | Guide                                          |
| --------------------------------------------------------- | ---------------------------------------------- |
| Approve a plan, keep a bench or check what can be deleted | [Approve a change](guides/approve-a-change.md) |
| Find the owner of a change and regenerate its pages       | [Develop](guides/develop.md)                   |
| Choose a proof and a safe place to run it                 | [Test](guides/test.md)                         |
| Rehearse a build, sign it and check the download          | [Release](guides/release.md)                   |

The [SSH probe](concepts/architecture.md#how-does-a-call-reach-a-machine) checks
build compatibility. It does not forward Spwn requests to manage the other Mac.

## Concepts

| Question                                          | Page                                                      |
| ------------------------------------------------- | --------------------------------------------------------- |
| Where does a call go and what can each unit know? | [Architecture](concepts/architecture.md)                  |
| What does the engine trust on this Mac?           | [Trust boundaries](concepts/trust.md)                     |
| How would an agent keep what it learns?           | [The Mind](concepts/mind.md), a design in draft           |
| How would an agent find what a machine offers?    | [One MCP server per machine](concepts/mcp.md), a proposal |

## Reference

`make generate` builds these pages from the tree.

| Look up                                                           | Page                                            |
| ----------------------------------------------------------------- | ----------------------------------------------- |
| A command, its inputs and its eligibility under the link protocol | [Commands](reference/commands.md)               |
| A configuration key and its default                               | [Configuration](reference/configuration.md)     |
| A unit and the code it owns                                       | [Map](reference/map.md)                         |
| The names an extension can use                                    | [Extension API](reference/extension-api.md)     |
| The fields of a plugin file                                       | [Plugin manifest](reference/plugin-manifest.md) |
| The extensions and plugins that use each part of the APIs         | [API coverage](reference/api-coverage.md)       |
| Which document fields have examples in the specs                  | [Schema coverage](reference/schema-coverage.md) |
| The channel families the protocol compares                        | [Link channels](reference/channels.md)          |

## Decisions

Use the [decision index](reference/decisions.md) to check a record's status and open its text.
Each [record](decisions/) owns its rationale. Use the [template](decisions/_template.md)
for a new proposal. Only the owner accepts a decision.
