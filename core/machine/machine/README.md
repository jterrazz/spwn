# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

## Owns

- The [fleet](internal/application/fleet.ts), its local Mac, guests and the
  machines reached through paired Macs.
- [Life cycle operations](contract/machines.ts), names and the records needed
  to identify each creation.
- [Keep and the closed Rebuild call](contract/rebuild.ts).

## Never

- Infers permission to remove a disk from its name alone.
- Sends a rebuild to another Mac or starts a replacement guest.

## What does keeping a machine change?

Keep clears the throwaway mark on the existing record. It can be repeated.
It leaves the guest and its disk in place. [Keep specs](specs/machine/keep/)
exercise the record change.

Rebuild remains recognizable so a saved command can explain why it cannot run.
The [refusal](internal/application/rebuild.ts) has no machine, store or hypervisor.
[The refusal spec](specs/machine/rebuild/unavailable.test.ts) checks that even
typed confirmation grants nothing. See [ADR-042](../../../docs/decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md).

## Where does cleanup decide?

A user request and an unattended cleanup have separate requirements.
Read [bench specs](specs/machine/benches/) and [the rules](../../engine/rules/README.md)
before changing the record of a creation or the checks around removal.
