# core/extension

The one API everything that extends the core is written against, the core's own bricks included.

An extension is one value, `extension.Extension{...}`, and each field of it is a concept of the core. An absent field is an absent contribution. Everything that crosses is a document; an extension reaches a machine through the handle and nothing else.

| Concept         | What an extension gives                                                                                   | Who in the core owns it        |
| --------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `Call`          | one declared act on a machine; its command, wire and skill are derived                                    | `engine`, through `host.Calls` |
| `Page`          | a place on every machine: a pattern, the call that answers it, blocks or code                             | `machine`                      |
| `Key`           | a top-level key of a Machinefile, its phase, the plan that brings a machine to it, and what it takes back | `machinefile`                  |
| `Check`         | a read that says what is wrong on a machine, with the repair                                              | `overview`                     |
| `Job`           | what the core does again for a machine at every beat of its clock, told the time                          | `engine`, by `engine.beat`     |
| `History`       | documents the core keeps for it, one history per machine, bounded, described                              | `engine`, through the handle   |
| `Kind`          | a kind of store entry it owns, the entries it ships, what makes a document one                            | `host.Entries`                 |
| `Configuration` | its section of how the program runs: keys, kinds, defaults, which are secret                              | `engine`, resolved once        |
| `Grant`         | what it reaches beyond documents: `run-on-machine`, `host-files`, `run-as-root`, `home-files`             | `host.Scoped`, and the rules   |
| `Home`          | the folders of the home it reads and removes plain files of, through the door                             | `host.Scoped`, This Mac alone  |
| `Opens`, `Ends` | what it sets right as the engine opens, and lets go as it ends, waited for                                | the engine's process           |

Beside its calls an extension says how each is commanded, as a `Command`: what the call acts on, the marks its options and its refusals are derived from, and what it takes, input by input. The command line and the desktop app both read that one entry.

A page has one author for its body: `Blocks`, a presenter in Go under `page/` that folds the answer of its call into a document of the page's pattern, or `Code`, the name of a file of `display/` written with `definePage`. Both together, or neither, is refused when the program is composed. A page may also say one line of a machine, its `Brief`, which the overview reads by `overview.brief`. Every page, written or outlined, says where the tree lists it: its `Title`, its `Icon`, one of the closed list `core/kernel/page` draws (`arrows`, `checklist`, `database`, `grid`, `key`, `layers`, `link`, `plug`, `pulse`, `server`, `shapes`, `sun`), and its `Order`, a number from 1 no other page of its space says; a page with no title, an icon outside the list, a page with no order and two pages that tie are refused when the program is composed, and when the tree is judged. `page.go` gives a presenter the vocabulary of a document, by the names of `core/kernel/page`. A text input says the grammar it is held to: `name`, `address`, `command`, `words`, or `free`.

An extension is on for some machines and off for others, and the handle says which: `Machine.TurnedOn`. Off, it leaves that machine's navigation, and nothing it holds is deleted. What is on is read in one order:

1. the line for the extension under the key `extensions:` of the Machinefile the machine follows, `on` or `off`, which Spwn reads and never writes;
2. else the switch its owner turned by `spwn extensions on|off`, or by a call of the extension itself, one record of the engine's memory, store `extensions.switches`;
3. else the extension's default: on, or off for one marked `Opt`, which a machine has only once it is turned on there.

An extension turns its own switch for the machine it is handed by `Machine.Turn`, through the same one write as `extensions on|off`: the file the machine follows, when it names the extension, wins, and the handle answers its name with nothing written, for the extension to refuse in its own words. A call that turns one on widens what the machine does, so its command asks a name typed: a call whose declaration names no input asks the machine's, typed again after `--confirm` as `--on` gives it.

One thing waits for a concept and is written nowhere: a record only the owner can redo, which an extension does not keep.

## Proposed

- A call says what it `waits` for, a sheet or an engine call not built yet, and every face draws it closed to a press. It is in API 14, unreleased, forced by the desktop's stories of Storage, Ports and a machine's switches, and it waits for the owner's word.

## Read it in five minutes

1. `index.ts`: the face `@spwn/core/extension`, the one module an extension's code imports, closed: every type its signatures name and every value needed to build one, the makers of the page vocabulary, `wire`, `Mode`, `Context` and `strict` among them. Rule I-09 refuses an extension any other file of the core.
2. `extension.ts`: the value, and from it the files of each concept: `machine.ts` (the handle), `command.ts`, `key.ts`, `page.ts` (with the vocabulary of a page and its makers), `concepts.ts` (checks, jobs, histories, kinds), `scoped.ts` (a read over many machines) and `vocabulary.ts` (what the kernel lends the API). Together they are the port of `extension.go`, `page.go` and `scoped.go` in `__legacy__/go/core/extension/`, by the same names in camelCase (T1-EXTENSION), split by concept to the toolchain's length. Beta 1.0 is the Machine space alone: `Space` is `machine`, and a call acts on a machine or on This Mac.
3. `bind.ts` and `key.ts`: the makers, each taking one object and refusing a field it does not name in a sentence (`closed.ts`): `defineCall` (a call and the command it carries), `defineKey` (every form of a key), `defineKind`, `defineConfiguration`, and in `extension.ts` `defineExtension`; then the readers `entriesOf`, `remember`, `historyOf` and `configurationOf`. Where Go reads a document by a type parameter, each takes the document's declared value, and reads it as Go does with unknown fields disallowed, by `strict.ts`. The Go names they replace are lines of `specs/port/api/renamed.txt`.
4. `display.ts`: the face `@spwn/core/extension/display`, which an extension's `display/` and the desktop import: the document of a page as the window reads it (`blocks.ts`, `navigation.ts`, `values.ts`), `CallLine`, a call a page makes, `Client`, and `definePage`, the one way a coded page is written. It gives the window `program` from the kernel's browser-safe channel configuration for every command it displays or copies. It also gives `mark`, the mark of the surface a build is written against (`mark.generated.ts`).
5. `api.txt`: the surface the two faces emit (`specs/architecture/surface/`): every name each face exports, then every declaration they reach, the kernel's included, with each const's literal, the mark's aside. `make generate` writes it, then `mark.generated.ts`, its sha256: the one word `engine.judge` tells two builds apart by, so no number is carried anywhere. A change of the surface fails until both are written again. The Go's surface is kept frozen in `specs/port/api/extension.txt` for the twin test. A name both faces export is one declaration or a line of `specs/architecture/surface/twins.txt`, which only shrinks.
6. `filed.ts`: a seam of the core beside the API, which no face exports, so it is no line of the surface (plan amendment 188): the documents of a file and its record a Machinefile hands a key that prepares its own plan (`withDocuments`, `documentsOf`, `recordOf`), and the record such a key answers and reads back (`recording`, `recordedOf`, `keeps`, `keptOf`). No extension prepares a plan, and rule I-09 refuses it the file.
7. `specs/border/`: what the API promises an extension and the owner, proved through the specimen `extensions/example` and the suite of the host: a reach without its grant is refused and asks nothing; an extension reaches nothing of another; root runs a declared plan alone; the home is This Mac's alone; each maker refuses a field it does not name; composing is pure.

It is a surface and holds no holder. How the core holds an extension, `core/engine/host/`, and the conformance suite the specs of every extension run, `core/engine/specs/extensiontest/` (its entry `__setup__/suite.ts`), are the engine's.

## Owns

- The shape of an extension, and the mark of its surface, by which an engine and a face are of one build or of two.

## Never

- A brick of the core: the API is below them, so that they give through it too.
- A holder: what refuses an extension, scopes its handle or binds its calls is the engine's, never a folder here.
- The name of an extension: a program lists them, in its `extensions.go`.
- A way to load code while the program runs: an extension is compiled in and listed, or it is not there.
- A concept no living extension needs: one is added when an example forces it, and a test fails on a concept the specimen alone gives. The table of who uses what is generated, in the reference of the manual.
- The time read by an extension, or a file of its own for what it remembers: a job is told the time, and a history is kept by the core.
- A thing a machine can have: an app, a setting, a skill is held by a plugin of the store, and an extension gives at most the kind of one.
