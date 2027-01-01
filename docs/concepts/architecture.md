# Architecture

One engine manages the machines. The app and the terminal ask it the same questions. This page
follows one command to the machine, then shows where each part of the code lives.

New to words such as Machinefile or plugin? Read [the words of Spwn](words.md) first.

## How does a call reach a machine?

You type `spwn machinefile plan --on dev`.

```text
 terminal          window, menu bar
 apps/cli           apps/desktop
     │                  │
     └── the same call ─┘
              │ a local socket
              ▼
          the engine
          apps/engine
              │
              ▼
          the core
   machines, files, plugins
              │ plus what each
              ▼ extension adds
          the machine
```

1. **The terminal knows the words.** The [command line](../../apps/cli/README.md) builds its commands from
   the [declared calls](../../apps/engine/declared.ts) and a [table of names](../../apps/cli/commands.yaml).
   That is why `--help` works with the app closed.
2. **The app owns the engine.** The [desktop](../../apps/desktop/README.md) starts it, and the terminal
   reaches it through a local socket. With no app open, the command says so and stops.
3. **The program is put together in one place.** [`program.ts`](../../apps/engine/program.ts) gives the engine
   the Library, the journal and the extensions. [`core.ts`](../../packages/core/core.ts) joins the engine to
   what knows about machines.
4. **Each key of the file has an owner.** The [Machinefile brick](../../packages/core/machine/machinefile/README.md)
   reads the file and asks the owner of each key for its steps. It changes nothing.
5. **The plan comes back with a digest.** `apply` is a second call, and it carries that digest.
   [Nothing applies a file by itself](../guides/approve-a-change.md#know-when-a-machine-changes).

A few commands end in the terminal itself. `spwn open` asks macOS to launch the app, for example. The
[command reference](../reference/commands.md) lists every call, and says which ones the link
protocol would let another Mac ask.

**Another Mac cannot send calls today.** The [device-key transport](../../packages/core/engine/link/README.md)
is written, but the app you install does not open it. What works is an
[SSH probe](../../packages/core/engine/device/README.md#how-do-i-check-an-ssh-route): it checks that two
builds are compatible, trusts no key and forwards no call.

**A machine can ask too, as far as its scope goes.** In a machine, `spwn machines list` prints the same fleet,
and `spwn machines exec`, `ssh`, `cp` and `logs` reach the others with `machines:use`. With
`machines:manage`, it [makes machines](../../packages/core/machine/machine/README.md#how-does-a-machine-make-another)
and starts, stops or deletes those it made. The
engine opens a [private socket](../../packages/core/machine/machine/README.md#how-does-a-machine-ask-spwn) in
each machine that runs, and no port. What is asked there passes the same gate as any call.

### What if the window and engine disagree?

They could come from two builds, for example in the middle of an update. So each carries a mark: a hash
of the [extension surface](../../packages/core/extension/api.txt) it was built with, written by `make generate`
in [`mark.generated.ts`](../../packages/core/extension/mark.generated.ts).

The [window](../../apps/desktop/src/infrastructure/outbound/engine/engine.ts) sends its mark with
the status request, as `engine.judge`. It shows the engine as running only when the marks agree. An
empty mark fails too. This is a check of compatibility: it does not stop every read, and does not
prove who answers.

Two engines compare [one mark per family of calls](../../packages/core/kernel/channel/README.md). A mismatch on
a guard refuses the link. Any other mismatch turns off that family and those that need it. The
[database](../../packages/core/engine/memory/README.md) has a stamp of its own: a known older shape is
migrated, an unknown one is refused.

## What belongs in the core?

The core is what Spwn is with every extension removed.

| Part                                                                                                         | What it does                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| [Kernel](../../packages/core/kernel/README.md)                                                               | Describes a call, reads its inputs, carries its result and reports a failure.       |
| [Engine](../../packages/core/engine/README.md)                                                               | Runs calls, keeps state, compares channels and gives the rest access to the system. |
| [Machines](../../packages/core/machine/README.md)                                                            | Knows what a machine is, how to reach it, what its file means and how to change it. |
| [Extension](../../packages/core/extension/README.md) and [plugin](../../packages/core/plugin/README.md) APIs | Say what others can add.                                                            |

A **brick** is one unit of this code, with a declaration, a README and a public boundary. A **zone**
groups bricks that may depend on the same things. [Primitives](../../packages/primitives/README.md), such as the
journal, need only the kernel, so the program hands them to the engine.

Spwn handles machines, and [only machines](../decisions/048-spwn-handles-machines-and-only-machines.md).
The engine names no machine brick and no particular extension.

## Is it an extension or a plugin?

Ask who gets something new. If it is Spwn, write an extension. If it is a machine, write a plugin.

| If you want to                                 | Write                                                                                                          | Example                                                                |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Give the program a capability                  | An [extension](../../packages/extensions/README.md) against the [extension API](../reference/extension-api.md) | [List accounts](../../packages/extensions/machines/accounts/README.md) |
| Give a machine something it can install or set | A [manifest](../reference/plugin-manifest.md) in the [store](../../store/README.md)                            | [Set the Dock](../../store/machines/plugins/dock.yaml)                 |

### An extension is one value

It calls `defineExtension` and returns what it adds: calls, pages, checks, Machinefile keys.
[One list](../../apps/engine/extensions.ts) selects what ships. The core reads the value without
knowing who wrote it, and core bricks contribute through the same API.

- **It may import its own files and the two public faces of the API.** The
  [one exception](../../specs/architecture/__setup__/rules/extensions.ts) is `node:fs`,
  `node:fs/promises`, `node:path` and `node:os`, in infrastructure, with the `host-files` grant.
  Tests may import more.
- **It never imports another extension.** Two that need the same idea share it through the core.
- **Its `extension.yaml` says what its value produces**, and a
  [test](../../specs/extensions/manifest/manifest.test.ts) compares the two.
- **It cannot take the
  [name of a built-in plugin](../../packages/extensions/README.md#which-boundary-applies)**.
- **Removing one starts with what it left behind**, such as
  [network shares](../../packages/extensions/machines/ports/README.md#what-if-a-change-fails). Then drop its line
  from the list.

The [host's rules](../../packages/core/extension/README.md#what-does-the-host-accept) cover grants, clock jobs and
bounded histories. A [page](../../packages/core/kernel/page/README.md) can hold blocks or code, and a brief
for a machine.

### A plugin is data

A manifest imports no code. When a setting needs a procedure, `effect.ts` sits beside the
manifest, and the plugin API is the only other zone the [store](../../store/zone.yaml) may
import. [Register it in the store](../../store/README.md#how-do-i-add-an-item).

## Where is a file described?

Once. The description of a plugin's file feeds its reader, its error messages, its manual page and its
JSON Schema, so the four cannot tell different stories. It is written with the
[schema brick](../../packages/core/kernel/schema/README.md).

A described file names its kind and has one current shape. An unknown key is refused, sometimes with a
close spelling, and you fix it by hand. A syntax error can hide later mistakes.
[Machinefiles](../../packages/core/machine/machinefile/README.md) have their own reader, because each key has
its own owner.

Every field owes a proof: a case, or a line that says it is pending, under a
[limit](../../specs/architecture/ceilings.txt) that only falls.
[Schema coverage](../reference/schema-coverage.md) shows which is which, and
[API coverage](../reference/api-coverage.md) shows what is used. A
[test](../../specs/architecture/surface/documents.test.ts) compares the generated copies with their
source. It does not prove that your editor and the reader accept the same files.

## Whose value is it?

| A value that                                  | Belongs to                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| Changes how the program runs                  | A section of [configuration](../reference/configuration.md)                          |
| Changes a machine and can be read back        | A [setting](../../packages/core/machine/setting/README.md)                           |
| Describes desired work under a name in a file | A [Machinefile key](../../packages/core/machine/machinefile/README.md) and its owner |

The [engine](../../packages/core/engine/engine/internal/application/configuration.ts) reads configuration once, when
it starts: defaults, then `configuration.yaml` if there is one. Environment variables change nothing.
Each extension gets its own section. `spwn configuration show` prints a secret as `(set)` and an
empty one as blank.

Settings belong to plugins. A [name check](../../specs/architecture/__setup__/rules/configured.ts)
refuses an extension whose configuration key matches a setting of the store or a Machinefile key of
an extension, and the [host](../../packages/core/engine/host/host.ts) checks again when it joins the parts.

## What breaks if you cross a border

Say a rule about names calls the disk directly. You can no longer test the rule without a disk. So a
brick is cut in layers, and [a check](../../specs/architecture/__setup__/layers.ts) keeps their order.

| Layer                              | What belongs here                                       |
| ---------------------------------- | ------------------------------------------------------- |
| `contract/`                        | Public words, inputs, answers and failures              |
| `internal/domain/`                 | Decisions that need only those words and values         |
| `internal/application/`            | The order of work and the gateways it needs             |
| `internal/infrastructure/`         | An adapter for a gateway, independent of other adapters |
| `composition.ts` or `extension.ts` | The choice of adapters and what the unit exposes        |

When a rule needs the system, describe the operation as a gateway in `application/`. Give it the real
adapter at composition and a fake in a spec. A test beside a layer keeps that layer's limits.

The [architecture specs](../../specs/architecture/README.md) list every border, and their
[fixtures](../../specs/architecture/bites/) show each refusal word for word. Changing how parts join?
Run the [extension contract](../../packages/core/engine/__tests__/extensiontest/) and the
[assembly](../../apps/engine/specs/whole/) suites. Neither proves that Spwn still builds with an
extension or effect removed, so check that by hand.

## What the maintainer has not settled

The [decision index](../reference/decisions.md) says which records are accepted. These choices are open:

- Should an extension stay a typed value with a derived manifest, or register through a host function?
- Should settings, app support and permissions stay in the core? Should the place of images stay in
  storage until a second user needs it?
- Should the kernel and machine names, and an extension API below the machine zone, stay as they are, so
  core bricks can contribute through it?
- Should each unit keep its own typed configuration? One central type would mean a core edit for each
  new section.
- Should every extension command take the machine first? Today each follows its
  [declared inputs](../reference/commands.md).

## Next

- [Develop](../guides/develop.md) sets up a checkout and takes you to a first change.
- [The map](../reference/map.md) lists every unit and what it owns.
- [What Spwn trusts](trust.md) says what the engine takes for granted on your Mac.
