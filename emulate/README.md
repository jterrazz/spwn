# emulate

The emulator: the systems a machine runs, in memory and on a PATH, every answer held to what a real run attested, imported by proofs alone as `@spwn/emulate`.

## Owns

- The machine and its slices, the systems (`ubuntu`, `macos`), the strictness and the ledgers, the two faces, and the 33 programs every system has.
- Its public API, which its member exports: `.` (the primitives), `./cases` (an extension's ledgers read and checked), `./kit` (the two systems as a world boots them) and `./shim` (the PATH face).
- Imports nothing of the product and no extension: the runtime's own modules alone.

## Never

- Is imported by a product file, nor reached from a shipped program: a program composes the real system.
- Answers a run nobody attested or declared: the run is refused, and the proof that made it fails at `settled`, even when the code under proof caught it.
- Names an extension: an extension extends it by handing it programs.

## What is here

```text
emulate/
  src/                         the package: index.ts, cases.ts and world.ts its public faces; programs/<program>/
                               program.ts one program each; ubuntu and macos in definitions.ts; world.ts and
                               shim.ts put its programs on a PATH for an engine built to ship
  specs/emulator/              its tests in memory and on a PATH; extension/ holds a fixture extension, bells
  specs/oracle/                its tests against the Go: fuzz/, the kit fuzz against the Go kit, and engine/,
                               the Go oracle built as it ships on a world, which `make oracle-world` alone runs
```

Its data stays where the Go oracle reads it too: the cases, the attested rows and the ledgers of the package's programs are [`specs/systems/`](../specs/systems/README.md), which says what each program answers.

## The API, and what an extension adds to it

A proof composes its machine from the emulator's primitives: `defineState` (a slice of state, JSON alone), `defineProgram`, each refused without a `description`, the sentence its reference is generated from, `defineSystem`, `defineSeed`, and `createMachine(system, { programs, seeds })`, a machine that runs argv and is taken as a `snapshot`, `restore`d from one and `reset` to its system and seeds; `ubuntu` and `macos` are its systems, `accounts`, `clock`, `hardware`, `network` and `random` its slices so far.

- **The package's**: the machine and its slices, the systems, the strictness and the ledgers of `specs/systems/`, the two faces, and the 33 programs. Its own programs answer the flat state; each of its fields becomes a slice as its lot comes (`fs` is EMULATE-KERNEL's).
- **An extension's**, in its own folder, never in this one: its programs, defined with `defineProgram`, which answer through handles on the slices they declare and never the state itself; its own slices, named `<extension>/<name>`; its seeds; and its ledgers, beside its cases in `extensions/<extension>/specs/programs/`, the folder its definitions name: `<program>/cases/*.spec.yaml`, `attested/<system>.yaml`, `pending.txt` and `unattested.txt`. Its code sits in `extensions/<extension>/specs/__setup__/programs/`, as the toolchain puts a module of a specs tree. A program of its own is declared (`declared: { by, at, why }`), its name a line of `specs/systems/declared.txt`, or held to those ledgers, and is refused when it names a program the package models.
- The rules I-18 (a shipped program composes the real system), I-19 (the emulator is a proof's), I-20 (reached through its public API) and I-21 (it imports no extension) hold that border, in `specs/architecture`.
