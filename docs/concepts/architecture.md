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
Some commands end in the terminal itself. For instance, `spwn open` asks macOS to launch
the app. [Check the current directory first](../reference/configuration.md).
Its configuration can select the program that runs.

### What if the window and engine disagree?

`make generate` writes the [extension surface](../../core/extension/api.txt)
and [its SHA-256 mark](../../core/extension/mark.generated.ts). A stale
copy fails the surface check. The [window](../../app/desktop/src/infrastructure/outbound/engine/engine.ts)
asks `engine.judge` about its mark alongside the status request. It
waits for compatibility before showing the engine as running. An empty
or different mark fails that comparison. This check does not prevent
all reads or authenticate the peer.

For two engines, the [link protocol](../../core/kernel/channel/README.md)
compares separate marks. A guard mismatch refuses the link. Other
differences can disable a channel and those that depend on it. The
[database](../../core/engine/memory/README.md) has its own stamp.
It can migrate a known older shape but refuses an unknown one.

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
Their only core dependency is the kernel. The program supplies them at composition.
The engine names no brick of a space and no individual extension. [Product declarations](../../product.yaml)
mark Machines as running. The Agent and OS spaces are drafts, covering Agents,
Specs, Design and Workflows. Keep dependencies pointing from OS to
Agent or Machine and from Agent to Machine. Machine must stand alone.
[The Mind](mind.md) describes the design of one of those drafts.

## Is it an extension or a plugin?

| If you want to                                 | Write                                                                                                 | Example                                              |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Give the program a capability                  | An [extension](../../extensions/README.md) against the [extension API](../reference/extension-api.md) | [List accounts](../../extensions/accounts/README.md) |
| Give a machine something it can install or set | A [manifest](../reference/plugin-manifest.md) in the [store](../../store/README.md)                   | [Set the Dock](../../store/plugins/dock.yaml)        |

An extension returns one value through `defineExtension`. The
[program's list](../../app/engine/extensions.ts) selects what ships.
The core reads the value without importing its author. Only the Machine
space can be named in an extension today. Core bricks can contribute
through the same API without specifying a space. Keep the
[manifest](../../specs/extensions/manifest/manifest.test.ts) in
`extension.yaml` identical to what the value produces.

Product code can import its own files and the two public faces of the API.
The [host exception](../../specs/architecture/__setup__/rules/extensions.ts)
allows `node:fs`, `node:fs/promises`, `node:path` and `node:os` only
in infrastructure with the `host-files` grant. Tests have additional
imports. Check the [host rules](../../core/extension/README.md#what-does-the-host-accept)
before adding a grant, a clock job or a bounded history. A
[page](../../core/kernel/page/README.md) can supply blocks or code and
an optional brief for a machine.

An extension can ship entries for its own kinds. It cannot take a
[built-in plugin name](../../extensions/README.md#which-boundary-applies)
or import another extension. Removing a shipped extension includes
removing its registration. Review persistent effects first, including
[network shares](../../extensions/ports/README.md#what-if-a-change-fails).

A manifest imports no code. A setting that needs a procedure uses
`effect.ts` beside the manifest. The plugin API is
the only other zone the [store](../../store/zone.yaml) may import.
[Register it in the store](../../store/README.md#how-do-i-add-an-item).

## Where is a file described?

The [schema](../../core/kernel/schema/README.md) describes fields and how to read them.
For example, the same description of a plugin feeds the reader, its diagnostics, the manifest page
and the JSON Schema. [Schema coverage](../reference/schema-coverage.md) ties the fields to cases.
[API coverage](../reference/api-coverage.md) records use in the tree.

A described document names its kind and has one current shape. Fix
an unknown key by hand. A refusal can suggest a nearby spelling.
A syntax error can prevent further checks. [Machinefiles](../../core/machine/machinefile/README.md)
use their own reader and key owners.

Each required proof needs a case or a pending entry under the
[ceiling](../../specs/architecture/ceilings.txt). Remove a pending entry
when its case passes. An effect case uses fake systems. The
[regeneration test](../../specs/architecture/surface/documents.test.ts)
compares the JSON Schema and manual with generated copies. It does
not prove that an editor and the reader accept the same files.

## Whose value is it?

| A value that                                  | Belongs to                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| Changes how the program runs                  | A section of [configuration](../reference/configuration.md)                 |
| Changes a machine and can be read back        | A [setting](../../core/machine/setting/README.md)                           |
| Describes desired work under a name in a file | A [Machinefile key](../../core/machine/machinefile/README.md) and its owner |

At composition the [engine](../../core/engine/engine/internal/application/configuration.ts)
resolves each section once, from defaults then `configuration.yaml`
when supplied. It reads no environment overrides. An extension gets its
own section. `spwn configuration show` reports a nonempty secret as `(set)`
and leaves an empty one blank.

Settings belong to plugins. The [name check](../../specs/architecture/__setup__/rules/configured.ts)
rejects an extension configuration key that matches a setting it finds
in the store or a Machinefile key declared by an extension. The
[host](../../core/engine/host/host.ts) also checks for key collisions
when composing parts.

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
and [Test](../guides/test.md) for a proof that crosses them. The
[fixtures](../../specs/architecture/bites/) check exact diagnostics.
Run both the [extension contract](../../core/engine/specs/extensiontest/)
and [assembly](../../app/engine/specs/whole/) suites. Neither proves
that the program still builds after removing an extension or effect.
Check that change separately.

## Which design questions remain for the owner?

These questions record the choices under review. Check the
[decision index](../reference/decisions.md) for accepted records.

- Keep typed contributions and their derived manifests, or register
  through a host function?
- Keep settings, app support and permissions in the core? Keep image
  location in storage until a second user needs that contract?
- Keep the kernel and machine names and the extension API below the
  machine zone so core bricks can contribute through it?
- Keep typed configuration per unit? One central type would force a
  core edit to add or remove a section.
- Require the machine first on every extension command? Follow each
  command's [declared inputs](../reference/commands.md) today.
