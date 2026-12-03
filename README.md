# spwn

A strong core, extended through one API.

| Folder                  | Is                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `core/`                 | what the product is with nothing added: the kernel, the two APIs, the engine, three spaces           |
| `extensions/`           | everything the product can lose, each a folder that gives the core one value                         |
| `primitives/`           | bricks that stand alone, needing the kernel and nothing else                                         |
| `app/`                  | the one program: its three faces, its list of extensions, the proofs of its assembly                 |
| `ui/`                   | what every surface is drawn with                                                                     |
| `store/`                | everything installable by name, as data, one folder per kind; a plugin is a manifest                 |
| `native/`               | the one native code the engine loads: `door`, the calls of the system Bun cannot make                |
| `specs/`                | the rules of the tree, the proofs that cross units, and the test-only code several units share       |
| `packages/test/double/` | the emulator every proof composes its machines from, `@spwn/test/double`; no product file imports it |
| `scripts/`              | what is shipped beside the program and is no part of it: the script that installs it                 |
| `docs/`                 | the manual: [the architecture](docs/concepts/architecture.md)                                        |

The core is the kernel, the two API surfaces (`core/extension`, `core/plugin`), the engine (`core/engine`), which runs under the spaces and names none of their bricks, and the spaces of the product: `core/machine`, the one of beta 1.0; the Agent and OS spaces are drafts, kept in [`__drafts__/`](__drafts__/README.md) to migrate later.

Spwn is one program, hence one `app/`: its command line, its engine and its desktop app are three faces of it, each a folder inside; the window, the Guide of the first launch and the menu bar are parts of the desktop.
The one thing shipped beside it is the script that installs it, in `scripts/install/`.

Every unit is a folder, and [the map](docs/reference/map.md) lists them all: a `living` unit holds code that builds and is proved, an `outline` holds its README and its declaration, with the names of what it will give.

Start with [the map](docs/reference/map.md), then [`__legacy__/go/core/extension/extension.go`](__legacy__/go/core/extension/extension.go) and [`__legacy__/go/extensions/accounts/extension.go`](__legacy__/go/extensions/accounts/extension.go).

What can be added is two closed lists, each a page generated from the code: [the API of extensions](docs/reference/extension-api.md), and [the manifest of a plugin](docs/reference/plugin-manifest.md).

A file a person writes is described once, on [`core/kernel/schema`](core/kernel/schema/README.md): its reading, its refusals with their line and column, its page and its JSON Schema come from that one description, and [what each document supports](docs/reference/schema-coverage.md) lists every property with the proofs it owes. The manifest of a plugin is the first.

## How it is proved

```sh
make skeleton                  # the TypeScript: its toolchain's gates, the programs built for macOS, the door's cargo test, every bun test
make oracle-skeleton           # the Go oracle: gofmt, vet, the build for macOS, every test but its retired structural rules
make skeleton-build            # the Go program, .artifacts/go/spwn
```

The program is being ported from Go to TypeScript on Bun: the Go stays, frozen, as the oracle the port is held to, in `__legacy__/go` with the paths it had at the root, and its gates are the `oracle-*` targets. Its rules of the tree are retired there, so the borders below are the TypeScript rules' to hold, `specs/architecture/` (`specs/port/divergences.md`).

Nothing that exists only for tests sits unmarked among product code. In Go the mark is a folder named `specs`; a TypeScript member keeps `__tests__/`.

1. The test of a file is `x_test.go` beside it; the outcomes of a unit are in its `specs/` folder.
2. Everything else that exists only for tests (a fake, the suite of a contract, a stand-in, a kit) lives under the `specs/` of its owner; what several units share lives under the `specs/` of the root; the emulator of the systems a machine runs is a member of its own, `packages/test/double/`, whose data, which the Go oracle reads through a copy, lives beside it in `packages/test/systems/`.
3. Product code never imports a path that holds a `specs` folder, and a fake, a kit or a stand-in anywhere else fails: two rules of [the borders](__legacy__/go/specs/architecture/skeleton/borders.md) hold it.

Go cannot take `__tests__`: its tools skip every folder whose name begins with `_` or `.` ([what `./...` matches](https://pkg.go.dev/cmd/go#hdr-Package_lists_and_patterns)), so a test under it would never run.

## Known security limits

On a Mac the engine keeps its secrets in the keychain, and an item is read only by an engine the build VM's identity signed ([how a build is signed](docs/guides/develop.md)). The engine runs no code but its own: it is built from a Bun runtime struck of its switches, reads no file of its working folder as it starts, leaves no module out of its bundle, and is signed for the hardened runtime. What that does not hold against a program running as the same user:

| Limit                                                                                                                                                                                                                                                                                                                                                                                                                                           | What closes it                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| It can replace or delete a keychain item, with no prompt, whatever access the item is given: a file keychain protects who reads an item, not who writes it. The engine then reads the planted value.                                                                                                                                                                                                                                            | The data-protection keychain, whose items belong to a Team ID: a Developer ID and a provisioning profile.                 |
| It can read the file that keeps the Secure Enclave's wrapping of this Mac's device key, `device.key` in the engine's folder of state, and have the enclave sign as this Mac, on this Mac only; or delete it, and so end every pairing.                                                                                                                                                                                                          | A permanent key in the data-protection keychain under the team's access group: a Developer ID and a provisioning profile. |
| The owner's presence at a pairing is LocalAuthentication's answer, read inside the engine's process: it binds no key, and the enclave signs without it.                                                                                                                                                                                                                                                                                         | A key whose access control asks the owner's presence, which the enclave itself enforces: a Developer ID.                  |
| The engine loads a library of any signer: library validation is off, since the door is a library and the build VM's identity is self-signed, with no Team ID.                                                                                                                                                                                                                                                                                   | A Team ID on the engine and on the door.                                                                                  |
| It can swap the door's file between the moment the engine writes it into its state folder and the moment it loads it.                                                                                                                                                                                                                                                                                                                           | Library validation, so the same Team ID.                                                                                  |
| That the hardened runtime refuses `DYLD_INSERT_LIBRARIES` and a debugger is not proved: the macOS build VM runs with System Integrity Protection off, where every library named is loaded.                                                                                                                                                                                                                                                      | The proof on a Mac with System Integrity Protection on, at the switch rehearsal.                                          |
| A build no identity signed (ad hoc, as on a Mac without the build VM's key) is not hardened; it opens no item another build kept.                                                                                                                                                                                                                                                                                                               | Signing every build that runs on a person's Mac.                                                                          |
| The switches struck are those Bun 1.4.5 reads. A later Bun that renames one turns the suite red; one that adds a switch under a new name does not.                                                                                                                                                                                                                                                                                              | Each change of `.bun-version` reads the names its source declares and runs `specs/port/hardened` on the new build.        |
| The variables that steer the engine's own requests (`NODE_TLS_REJECT_UNAUTHORIZED`, `SSL_CERT_FILE`, a proxy) are read: they run no code, and can send what the engine sends to another host.                                                                                                                                                                                                                                                   | Not decided.                                                                                                              |
| It can write the engine's state folder, and `HOME` picks both that folder and the keychain's path. The vault delivers a secret to a machine on what the state says alone: that the machine is this Mac's and that the book grants it (`core/engine/vault/internal/application/vault.ts`, `deliver`), so a grant written into `memory.db` reads as one the owner made. Read in the code, not run: no call of the engine asks for a delivery yet. | Not decided.                                                                                                              |
