# image

The images a virtual machine is born from, built, kept and removed.

## Contract

- Owns: an image, its record, the build that makes one and the rule of when one may be removed.
- Imports: `core/kernel`, `core/extension`, and `hypervisor` through its contract.
- Imported by: `machine`, which is born from one, and `engine`, which composes it.
- For an extension: nothing yet; where images are kept on the host is read by the extension that measures the disk, through a contract of its own.
