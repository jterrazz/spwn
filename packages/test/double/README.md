# emulate

The emulator: the systems a machine runs, in memory and on a PATH, every answer held to what a real run attested, imported by proofs alone as `@spwn/test/double`.

## Owns

- The machine and its states, the systems (`ubuntu`, `macos`), the strictness and the ledgers, the two faces, and the 33 programs every system has.
- Its public API, which its member exports: `.` (the primitives and the types of its states), `./cases` (an extension's ledgers read and checked), `./data` (`packageData()`, the one loader of the package's data), `readExtensionFolder` of `.`, which reads an extension's folder at a path and `./bin`, the bin face of `src/face.ts` (the PATH face: `bin(system, { data, declared, ground, scripted })`, `guest`, `guestMarker`, `pinned`, `unclosed`).
- Imports nothing of the product and no extension: the runtime's own modules alone.

## Never

- Is imported by a product file, nor reached from a shipped program: a program composes the real system.
- Answers a run nobody attested or declared: the run is refused, and the proof that made it fails at `settled`, even when the code under proof caught it.
- Names an extension: an extension extends it by handing it programs.

## What is here

```text
packages/test/double/
  src/                         the package: index.ts, cases.ts and face.ts its public faces; programs/<program>/
                               program.ts one program each; ubuntu and macos in definitions.ts; bin.ts and
                               forward.ts put its programs on a PATH for an engine built to ship
  ../case/                        own.ts, which reads the data folder and hands it in as a value, and kernel.ts
  ../systems/                     its data, beside it: the cases, the attested rows and the ledgers
  ../specs/__setup__/             the generator of its reference, and what its tests share
  ../specs/emulator/              its tests in memory and on a PATH; extension/ holds a fixture extension, bells
  ../specs/oracle/                its tests against the Go: fuzz/, the system fuzz against the Go kit, and engine/,
                               the Go oracle built as it ships on a bin, which `make oracle-world` alone runs
```

Its data lives beside it, and the Go oracle reads a copy of it: the cases, the attested rows and the ledgers of the package's programs are [`packages/test/systems/`](../systems/README.md), which says what each program answers. The package names no file of the repository: it reads the files at a path its caller names, and nothing it exports seals a value handed in. Its one loader of that data, `packageData()` of `packages/test/case/own.ts`, has the package read that folder (`readPackageData`) and a proof hands the value in, a frozen `Folder` (its path and its files) the package knows. A machine, a bin and each face take that folder alone and refuse a copy, a spread, an assigned copy, a literal or an extension's folder; `defineExtension` takes alone a folder `readExtensionFolder(path, label)` read, and refuses a literal or the package's data. A forged folder must then be written on disk, where a diff shows it, and a proof names neither `readPackageData` nor the function the package's own tests write data in memory with (I-28, the second line). The package also refuses a folder whose `unattested.txt` or `pending.txt` is not what its cases say, so a row or a line added by hand is refused.

## The API, and what an extension adds to it

A proof composes its machine from the emulator's primitives: `defineState` (a state of state, JSON alone), `defineProgram`, each refused without a `description`, the sentence its reference is generated from, `defineSystem`, `defineSeed`, `defineExtension({ folder, programs })`, and `composeMachine(system, { data, extensions, programs, seeds })`, a machine of the package's data, its extensions' programs and the stand-ins a proof declared, that runs argv and is taken as a `snapshot`, `restore`d from one and `reset` to its system and seeds; `ubuntu` and `macos` are its systems; `systems(data)` gives the same two held to the data handed in, each booted on a ground to a machine that is run, observed and read as the proofs of `core/plugin/specs/effecttest` read it, `grounds(data)` names every ground a case lays (`git/signed`), and `messageOf` reads a refusal as seen; `accounts`, `clock`, `hardware`, `network` and `random` its states so far, typed `Accounts`, `Clock`, `Hardware`, `Network`, `Random` and `Services`. A machine runs `run({ argv, stdin, caller })`, `caller` being `user` or `root` (the run behind `sudo -n`), and starts a process by `serve({ program, process, env })`; a seed lays a file as its text, or as `{ content, mode, owner }` at its clean path.

### The reference writes itself

A case is data, so the reference is generated from it: [`packages/test/docs/reference/`](../docs/reference/README.md) holds a page for each program (its scenarios, then each case with its ground, command, exact answer, and the real run that attested it or the word pending), a page for each state (which programs declare it), and an index with the counts; an extension's cases appear on a page beside them, in the folder its definitions name. `make generate` writes the pages, and `packages/test/specs/emulator/docs/docs.test.ts` holds each to what the generator writes now, so a case added without its page is red and a new case is a documented use case with no prose to write.

### What an answer may do

A scenario's `answer` is synchronous and handed one run: the words its shape named, the run's input, and a handle on each state its program declares. One run is one atomic step: the answer reads and writes through those handles a copy of the machine's state, which becomes the machine's only when the answer returns; a run refused, or an answer that throws, leaves the state as it was. An answer reaches no clock, file, network or randomness but the states it declares, and says `refused` for a run of its shape no case has said.

### The time of a machine, and the host

A machine's time moves only when it is quiescent: no process it runs can move, and the proof that drives it waits on it alone, which the end of the job queue tells. The refusal of host I/O is opt-in: only what a proof hands `machine.hosted(work)` is counted, and a jump due while it is in flight refuses the run; host I/O or a host timer a proof awaits bare is invisible to the machine, which may jump its time under it. Rule I-31 is an allow-list over every proof that composes a machine: each value it awaits is followed back through names, helpers and what they return, and must come from the emulator, a kernel, `machine.hosted(...)`, a file of the product that reaches the bin through a kernel alone, or plain data; anything else (a global of the runtime, a module of the runtime that waits, `new Promise`, `import()`) is refused. A read of a program's end counts as a wait only until the proof next calls the machine.

The processes of a machine answer only what a kernel case proves on both kernels, and run no shell and no script: a program the machine doubles (`cat`, `pwd`, `sleep`, `env`) starts only on the words, the environment and the input a case hands it exactly. A signal, a start or a write no case proves is refused, its sentence asking for the case; a case that starts a shell says `real-only: TIER-R` and runs on the real kernel alone.

- **The package's**: the machine and its states, the systems, the strictness and the ledgers of `packages/test/systems/`, the two faces, and the 33 programs. Its own programs answer the flat state; each of its fields becomes a state as its lot comes (`fs` is EMULATE-KERNEL's).
- **An extension's**, in its own folder, never in this one: its programs, defined with `defineProgram`, which answer through handles on the states they declare and never the state itself; its own states, named `<extension>/<name>`; its seeds; and its ledgers, beside its cases in `extensions/<extension>/specs/programs/`, the folder its definitions name: `<program>/cases/*.spec.yaml`, `attested/<system>.yaml`, `pending.txt` and `unattested.txt`, which its own setup reads and hands to `defineExtension` as its `folder`. Its code sits in `extensions/<extension>/specs/__setup__/programs/`, as the toolchain puts a module of a specs tree. A program of its own is held to those ledgers, or is a stand-in declared (`declared: { by, at, why }`), its name a line of the `declared.txt` that the package's loader reads (`packages/test/systems/declared.txt`, a list T0-RATCHET caps), and handed to a machine's `programs`; either is refused when it names a program the package doubles.
- The rules I-18 (a shipped program composes the real system), I-19 (the emulator is a proof's), I-20 (reached through its public API) I-21 (it imports no extension) and I-28 (the package's data has one loader) hold that border, in `specs/architecture`.
