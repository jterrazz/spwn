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
- Runs an install step after a supplied `--seen` digest fails the [plan check](internal/application/seen.ts).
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

## What does a direct plugin plan cover?

`spwn plugins plan @spwn/git --on dev --json` returns a digest of the machine
name and the ordered steps as displayed. On `plugins install`, `--confirm @spwn/git`
gives consent by name. Add `--seen` with the digest to compare the new plan
before any install step runs. Without it, a confirmed install can run the
plan it computes now. The comparison covers neither the notices nor everything
a step will read.

**Trust the publisher of a script URL before confirming.** [Planning](internal/application/plugins.ts)
shows the URL and the plugin sum without fetching the script. The source check
covers the plugin file and files it references in the store. It does not cover
the response from the URL. An install can run different bytes at the same
address under the same digest. A [direct update](internal/application/updating.ts)
fetches and trusts the script again. An inline script has no such update step.

On macOS a [non-admin script with unknown writes](internal/application/running.ts)
needs a [sandbox profile](../../engine/system/internal/application/root/steps.ts).
The profile limits ways to request privileges, but still allows writes as the
user. A file a script leaves behind can take effect at a later login. This
profile does not cover ordinary package manager steps or Linux guests.

An [`installed-if` check](internal/application/held.ts) can look for a command
or path. A script supplied as the check is never run. With only that check and
no record, the installer may run again.

## What does a record prove?

- `spwn plugins list --on dev` shows install records. A `begun` record can mean
  interrupted work. An [unsupervised admin step](specs/plugin/guards/) may still
  be running. Inspect the machine before retrying. An install can repeat steps.
- [Removal](specs/plugin/install/) considers names recorded as added, still present
  and unclaimed by another record. A script record cannot undo the script's writes.
  [File marks](specs/plugin/files/) are separate. Check notices for changes made by hand.
- Bun, uv, mise and mas [keep no install record](internal/domain/providers/).
  A record-based update or removal therefore misses those installs. An App Store
  app needs an account already signed in and follows the store's own updates.
- The [followed policy](internal/application/followed.ts) can rule out a manager.
  Changing a preference does not migrate an installed item. A [move](specs/plugin/moving/)
  can remove the old copy before the new install fails. There is no automatic rollback.
- [Version checks](specs/plugin/managers/) still rely on what the manager serves.
  A version number does not pin the bytes of a download.

## What does import write?

`spwn plugins import ~/spwn-import --on dev` asks the available managers with
a supported listing and compares their answers to the Library. It runs no
install steps and changes no install records. The engine writes `machinefile.yaml`
and `to-sort.yaml` for review **under its own account's home**, even when reading
a guest. Choose a fresh folder. An existing draft blocks the write.
See [import cases](specs/plugin/imported/) and [consent cases](specs/plugin/consent/).
