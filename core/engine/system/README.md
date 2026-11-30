# system

The one door to the programs and the files of a computer, and the record of each write.

## Contract

- Owns: the running of a program of the computer; the reading and the writing of its files; the record of every file a write changed, so that what was declared can be held against what happened.
- Imports: `core/kernel`.
- Imported by: every brick that reaches the computer, through its contract; none runs a program or writes a file itself.
- For an extension: nothing new; it reaches a machine through the handle, and the handle is given by this door.

One door per real system. `os/exec` and a write by `os` belong under this brick. Adapters are still outside, named one by one in the rule that holds the door, and each comes behind it when this brick is written: among them the one that drives the hypervisor, the one that keeps the applied settings, the one that keeps the histories, and the one by which the command line starts the desktop app.
