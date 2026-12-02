# specbook

Read the specifications of a project: what each one says, and where each line is proved.

## Contract

- Owns: the specifications of a project as the OS space shows them: what each one says, and the proof that holds it.
- Imports: `core/extension`, the standard library, itself.
- Imported by: nothing; one line of `__legacy__/go/app/extensions.go` lists it.

Its name is `specbook`, the book of a project's specs, and the owner may rename it. The name had to be a word used nowhere else: `specs` is a test root of the toolchain, and the name of an extension is its folder, which no other file of the tree may say. The owner's word "Specs" is the label of its page, which the target tree of the OS space, `__legacy__/go/app/specs/trees/os.json`, already says as `os/specbook`; the outline declares that page by its title, Specs.

It declares no call, so the command line has no word for it yet: its noun appears in the group of the OS space the day it declares one.

What it waits for is `extension.go`, by name.
