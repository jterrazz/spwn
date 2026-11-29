# hypervisor

The contract of what runs a virtual machine, below images and machines.

## Contract

- Owns: the closed contract a virtual machine is created, started, stopped and removed through, and its one adapter per technology that runs machines.
- Imports: `core/kernel`.
- Imported by: `image` and `machine`, through its contract.
- For an extension: nothing; the list of what runs a machine is closed, and no extension adds to it.
