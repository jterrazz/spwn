# setup

The first run on a machine, which names it and prepares the folders the program keeps its files in.

## Contract

- Owns: `setup.init`, the command `init`. It judges the name first, a word of lowercase letters, digits and dashes; then keeps it as the preference `name` of this Mac, in the memory of the engine; then makes the folder of the program's data, `~/.local/share/spwn-next`, with `vms` and `sources` in it, below the home through the one door. A second run with the same name changes nothing; with no name it keeps the one this Mac has; with another it renames.
- A Mac whose Machinefile gives its name under `preferences:` takes that one and keeps nothing for it; a name given beside it is refused, `setup.declared`, since the file wins and Spwn never rewrites it.
- Imports: `core/kernel`, and `core/engine/system` through its contract, for the door.
- Imported by: `core/core.go`, which composes it with the preferences the engine keeps.
- For an extension: nothing.

## Never

- A file of the released program, or one of the owner: no shell file, no shim, no file of its configuration. The proof is `app/specs/init_test.go`: a home seeded with the released tree, its folder of state closed to everyone, sees `init` run twice, and every seeded path keeps its bytes.
- A question: with no name given and none kept it is refused, `setup.unnamed`, naming `--name`. Asking the name at a terminal is owed.
