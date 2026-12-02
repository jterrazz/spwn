# core/engine

The engine: what runs under the three spaces, holds the parts of the program, and names no brick of a space and no extension.

It is the fourth part of the core, beside the kernel, the two APIs and the three spaces. The spaces stand on it: a space imports the engine, the engine imports none of them, and the one file that hands it their bricks is `__legacy__/go/core/core.go`.

| Brick         | Status  | Is                                                                                       |
| ------------- | ------- | ---------------------------------------------------------------------------------------- |
| `engine`      | living  | holds the parts: refusals at composition, the scoped handle, the configuration, the beat |
| `permissions` | living  | the consents macOS gives the program on its Mac: each read truthfully, asked for         |
| `navigation`  | living  | the tree of each space and machine, the read of one page, the pages Find lists           |
| `findings`    | living  | what needs the owner: ranked, counted per scope, cleared only from this Mac              |
| `device`      | living  | who holds a key this Mac paired with: the book, its seal, pairing, forgetting, the door  |
| `link`        | outline | two engines talking: the door, the hello, the verdict per channel, the mirror            |
| `vault`       | living  | the secrets this Mac keeps, and the grant of a name to a machine, never of a value       |
| `memory`      | outline | what the engine remembers, in one embedded database file, each row a described document  |
| `migrations`  | outline | the numbered steps that bring that memory from one shape to the next, forward only       |
| `system`      | outline | the one door to the programs and the files of a computer, and the record of each write   |

Ten bricks. Two folders beside them are no brick: `host/`, how the engine holds a part (what it refuses, the handle scoped by grants, the calls with their machine, the entries, the manifest), and `__legacy__/go/core/engine/specs/extensiontest/`, the conformance suite every part runs and a machine held in memory.

## Owns

- The holding of every part of the program, the ones of the spaces and the extensions alike, through the one API.
- What belongs to the Mac the program runs on, whatever the space: its permissions, the devices it paired with, its secrets, its memory, what needs its owner.
- The doors to what is outside the program, one each: programs and files behind `system`, the network behind `link`, the database behind `memory`.

## Never

- The name of a brick of a space: `__legacy__/go/core/core.go` hands them, and the engine composes whole with none.
- The name of an extension: `__legacy__/go/app/extensions.go` lists them.
- A secret, a migration or a pairing kept by an extension: an extension keeps nothing only the owner can redo.

## The invariants it holds, and where each stands

- **A call is local unless it says otherwise.** A far Mac reaches only a call marked for it, and is refused before the handler. It is a sentence of `link` until the declaration of a call carries its reach.
- **A device never clears a finding about itself.** Such a finding lives in the book of `device`, and its clear is a local call. It is a sentence of `findings` and `device`.
- **The proof of lockdown is the hypervisor's.** A machine starts onto the network only with a proof the brick `core/machine/hypervisor` gives; the document of an image never claims it, and a rule refuses one that does.
- **One door per real system.** A rule holds `os/exec`, a write by `os` and `net` to their brick here, with the short list of the adapters still outside.
