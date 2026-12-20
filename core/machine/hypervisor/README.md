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

## What does a bridged boot require?

The default network is `nat`, behind the Mac. A bridged start needs a
[default interface](internal/application/opened.ts). On a recognized Wi-Fi
interface, [boot tracking](internal/application/booted.ts) can refuse a second
bridged guest. Lockdown runs behind the Mac first, without shared folders.
The guest must stop before booting onto the network. The proof belongs
to that start. Check the guest after an interruption between boots.

## What can change between checks?

The engine [places Tart](internal/infrastructure/tart/place.ts) under its
data directory. [Before running that copy](internal/infrastructure/tart/run.ts)
it checks the executable and its recorded sum. The runner still uses a path.
Keep the directory private. A replacement after the check can escape detection.

During image operations a [receipt](contract/hypervisor.ts) lets the adapter
recheck the guest and its disk. Only an inconclusive observation gets one
retry. A mismatch or exhausted retry can block cleanup. The check and Tart's
own name lookup are separate. See [image recovery](../image/README.md#what-can-a-failed-build-leave)
and the [pending Mac scenarios](../../../specs/acceptance/hypervisor/).
