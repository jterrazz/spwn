# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

## Owns

- The [fleet](internal/application/fleet.ts), its local Mac, guests and the
  machine reports the [link protocol](../../engine/link/README.md) can carry.
- [Life cycle operations](contract/machines.ts), names and the records needed
  to identify each creation.
- [Keep and the closed Rebuild call](contract/rebuild.ts).

## Never

- Infers permission to remove a disk from its name alone.
- Sends a rebuild to another Mac or starts a replacement guest.

## What changes at creation?

[Creation from a file](internal/application/instance.ts) reads `image` and
`size` as defaults. Explicit flags win. It then asks the new machine to
follow the file. If that last step fails, the machine can already exist.
Check `spwn machines list` before retrying. Following can enable
[scheduled work](../machinefile/README.md#when-is-a-file-followed).

A rename keeps the id. Stop a guest before resizing or deleting it. A disk
can grow only. The [size check](internal/domain/machine.ts) sets a minimum
of `256G` for macOS. Check the [network mode](../hypervisor/README.md)
before exposing a guest on the surrounding network.

## Which files can the guest change?

- `--mount code/app,notes` names **writable** folders relative to your home.
  Give each a distinct final name. The whole home, links, `.ssh`, `.gnupg`,
  `Library`, `.config` and `.local` are off limits. [Mount checks](internal/infrastructure/own/shares.ts)
  compare folders before and after the hypervisor opens their paths. A swap
  and reversal between reads may escape detection. Share only trusted paths.
- [Copy](internal/domain/copy.ts) uses `dev:~/Documents/report.pdf` for a guest
  and a plain path for This Mac. Local paths must be below the home, outside
  top-level hidden entries and `Library`. A copy is limited to 256 MiB and a
  folder to 10,000 entries. **`--overwrite` replaces the destination whole.**
  Folders are never merged. See [copy](specs/machine/copy/) and
  [mount](specs/machine/mount/) cases.

## What does keeping a machine change?

Keep clears the throwaway mark on the existing record. It can be repeated.
It leaves the guest and its disk in place. [Keep specs](specs/machine/keep/)
exercise the record change.

Rebuild remains recognizable so a saved command can explain why it cannot run.
The [refusal](internal/application/rebuild.ts) has no machine, store or hypervisor.
[The refusal spec](specs/machine/rebuild/unavailable.test.ts) checks that even
typed confirmation grants nothing. See [ADR-042](../../../docs/decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md).

## Where does cleanup decide?

`machines delete` asks for the machine name again. A manual `machines cleanup`
asks for bare `--yes` and can delete **every stopped throwaway** and its disk
when no machine is named. The automatic rule's one-day wait does not apply.
A running throwaway is left alone. Check [the selection](internal/domain/machine.ts)
before consenting.

If deletion reports “some of its records kept”, the guest may be gone while
grants or dismissals remain. [Check grants before reusing the id](../../engine/vault/README.md#before-reusing-a-machine-id).
Read [bench specs](specs/machine/benches/) and [the rules](../../engine/rules/README.md)
before changing the record of a creation or the checks around removal.
