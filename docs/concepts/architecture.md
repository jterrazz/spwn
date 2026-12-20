# Architecture

The command line and desktop ask one engine to manage machines through the same calls.

| To understand                        | Start with                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| The path from a request to an answer | [The three faces](#how-does-a-call-reach-a-machine)                             |
| The units that can change together   | [The core](#what-belongs-in-the-core) and [repository map](../reference/map.md) |
| Where to add a capability            | [Extensions and plugins](#is-it-an-extension-or-a-plugin)                       |
| Where a value comes from             | [Documents](#where-is-a-file-described) and [configuration](#whose-value-is-it) |
| An import refused by a check         | [The borders](#what-breaks-if-you-cross-a-border)                               |

## How does a call reach a machine?

Take `spwn machinefile plan --on dev`. The terminal needs to know how to ask,
and the machine needs to know how to plan. They share the description of the call.

1. The [command line](../../app/cli/README.md) derives the words and inputs from the
   [declared calls](../../app/engine/declared.ts) and its [command names](../../app/cli/commands.yaml).
   Reading help requires no running engine.
2. The [desktop](../../app/desktop/README.md) starts the engine. A local request reaches it
   through the engine socket. The shipped app does not open or dial the
   [device-key transport](../../core/engine/link/README.md). Its separate
   [SSH probe](../../core/engine/device/README.md#how-do-i-check-an-ssh-route)
   checks build compatibility without admitting a key or forwarding calls.
3. The [program](../../app/engine/program.ts) supplies the Library and journal.
   The [composition of the core](../../core/core.ts) joins the engine to the machine bricks.
4. [Machinefile](../../core/machine/machinefile/README.md) asks each key's owner for its
   steps. For a manual apply, review the plan and supply its digest in a separate call.
   A [scheduled run](../guides/approve-a-change.md#check-the-schedule) computes its own
   digest for the current file, including work omitted from a manual selection.

The [command reference](../reference/commands.md) shows eligibility under the link protocol.
Some commands end in the terminal itself. For instance, `spwn open` launches the app.

## What belongs in the core?

A brick is a unit with a declaration, a README and a public boundary.
Its zone groups it with units that follow the same dependency rules.

| Part                                                                                       | Responsibility                                                                                 |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| [Kernel](../../core/kernel/README.md)                                                      | Describe a call, read its inputs, represent its result and report a failure.                   |
| [Engine](../../core/engine/README.md)                                                      | Run calls, hold state, compare channels and give the rest of the program access to the system. |
| [Machines](../../core/machine/README.md)                                                   | Know what a machine is, how to reach it, what its file means and how to change it.             |
| [Extension](../../core/extension/README.md) and [plugin](../../core/plugin/README.md) APIs | Define what others can add.                                                                    |

[Primitives](../../primitives/README.md) such as the journal stand on their own.
The program supplies them at composition. [Product declarations](../../product.yaml)
mark Machines as running. Agents, Specs, Design and Workflows are drafts.
[The Mind](mind.md) describes the design of one of those drafts.

## Is it an extension or a plugin?

| If you want to                                 | Write                                                                                                 | Example                                              |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Give the program a capability                  | An [extension](../../extensions/README.md) against the [extension API](../reference/extension-api.md) | [List accounts](../../extensions/accounts/README.md) |
| Give a machine something it can install or set | A [manifest](../reference/plugin-manifest.md) in the [store](../../store/README.md)                   | [Set the Dock](../../store/plugins/dock.yaml)        |

An extension returns one value through `defineExtension`. The
[program's list](../../app/engine/extensions.ts) selects what ships.
The core reads the value without importing its author.
An effect that needs a procedure lives beside its plugin file and uses the plugin API.

## Where is a file described?

The [schema](../../core/kernel/schema/README.md) describes fields and how to read them.
For example, the same description of a plugin feeds the reader, the manifest page
and the JSON Schema. [Schema coverage](../reference/schema-coverage.md) ties the fields to cases.
[API coverage](../reference/api-coverage.md) answers a different question about use in the tree.

## Whose value is it?

| A value that                                  | Belongs to                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| Changes how the program runs                  | A section of [configuration](../reference/configuration.md)                 |
| Changes a machine and can be read back        | A [setting](../../core/machine/setting/README.md)                           |
| Describes desired work under a name in a file | A [Machinefile key](../../core/machine/machinefile/README.md) and its owner |

## What breaks if you cross a border

An inward dependency on a concrete system makes the rule impossible to exercise on its own.
[The layer checks](../../specs/architecture/__setup__/layers.ts) keep the following order.

| Layer                              | What belongs here                                       |
| ---------------------------------- | ------------------------------------------------------- |
| `contract/`                        | Public words, inputs, answers and failures              |
| `internal/domain/`                 | Decisions that need only those words and values         |
| `internal/application/`            | The order of work and the gateways it needs             |
| `internal/infrastructure/`         | An adapter for a gateway, independent of other adapters |
| `composition.ts` or `extension.ts` | The choice of adapters and what the unit exposes        |

When a rule needs the system, describe the operation at the application boundary.
Supply the real adapter at composition and a fake in a spec.
A test beside a layer keeps that layer's limits.
Use [the architecture specs](../../specs/architecture/README.md) for the enforced borders
and [Test](../guides/test.md) for a proof that crosses them.
