# hypervisor

The contract of what runs a virtual machine, below images and machines.

## Owns

- The [guest contract](contract/hypervisor.ts) used by machines and images.
- [Guest operations](internal/application/hypervisor.ts), the
  [time bound](internal/application/bounded.ts) of a command and the
  [Tart adapter](internal/infrastructure/tart/).

## Never

- Selects a Machinefile or decides which guests the owner wants.
- Assumes that sending a stop request means the guest is already stopped.

## What must a change to guest state preserve?

| Operation           | Check                                                                         |
| ------------------- | ----------------------------------------------------------------------------- |
| Pull a source       | Check its digest pin before asking the adapter.                               |
| Start with lockdown | Establish the required proof on a run behind the Mac without a shared folder. |
| Stop                | Drop the proof and check the reported state.                                  |

The [sequence](specs/hypervisor/sequence/), [proof](specs/hypervisor/proof/)
and [identity](specs/hypervisor/identity/) specs cover different parts of this path.
They do not establish the guarantees required to rebuild a machine.
[ADR-042](../../../docs/decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md)
keeps that operation closed.
