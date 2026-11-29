# hypervisor

The contract of what runs a virtual machine, below images and machines.

## Contract

- Owns: the closed contract a virtual machine is created, started, stopped and removed through, its one adapter per technology that runs machines, and the proof of lockdown a start onto the network takes.
- Imports: `core/kernel`.
- Imported by: `image` and `machine`, through its contract.
- For an extension: nothing; the list of what runs a machine is closed, and no extension adds to it.

A guest that is not locked down never runs on the network. The proof is given here, after the lockdown was done and read back, and no book can hold one. The document of an image never claims it: a rule refuses an image whose document says `lockdown`.
