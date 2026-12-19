# plugin

What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.

| To trace                           | Start with                                                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| A plugin's declaration             | [Manifest](../../plugin/README.md) and [Library](../../../primitives/library/README.md)                                      |
| Dependencies and package managers  | [Order](internal/domain/order.ts), [methods](internal/domain/method.ts) and [providers](internal/domain/providers/)          |
| A plan and the digest the user saw | [Planning](internal/application/planning.ts) and [approval](internal/application/seen.ts)                                    |
| Files, blocks and records          | [Placement](internal/domain/placed.ts), [ownership](internal/application/owning.ts) and [records](internal/domain/record.ts) |
| An import draft                    | [Import](internal/application/importing.ts)                                                                                  |

## Owns

- The [calls](contract/plugins.ts) that list, show, plan, install, update, move,
  remove and import plugins on a machine.
- Combining packs and individual plugins, resolving their install methods and
  reporting what was already present.
- The parts of an install Spwn can identify and take back.

## Never

- Assumes that seeing an app on a machine proves Spwn put it there.
- Runs a changed install under an earlier plan's digest.
- Overwrites a hand edit just because an old record names the file.

## How does an install become a plan?

1. Resolve the requested names and [packs](internal/application/packs.ts).
   Place a dependency before the plugins that require it, once even if several require it.
2. Choose a method for each item using the target and the file's policy.
   Read what the [manager already holds](internal/application/held.ts).
3. Collect the steps and pins. For APT, [the archive reader](internal/application/archive.ts)
   can refresh metadata in a temporary directory while planning. A plan can need a network.
4. Show the plan. [Install specs](specs/plugin/install/) and
   [consent specs](specs/plugin/consent/) cover the check before execution.

## What does a record prove?

A declaration describes what a plugin wants. A probe describes the machine now.
An install record describes what Spwn can account for. Keep these questions separate
when changing updates, file ownership or removal.

- Check [manager specs](specs/plugin/managers/) when changing detection or version resolution.
- Check [file specs](specs/plugin/files/) for existing content and changes made by hand.
- Check [moving a plugin](specs/plugin/moving/) before changing the selected manager.
- Check [import specs](specs/plugin/imported/) for what a draft may write.
  Import reads the machine and Library to prepare files for review.
