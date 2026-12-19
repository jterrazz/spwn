# engine

What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.

It is where the API is honoured: `Over` takes a list of `extension.Extension` it has never heard of, refuses what the core cannot hold, collects each concept once, and gives every handler a machine scoped by its grants. It names no brick of a space: the bricks that own a concept are handed to it as `Spaces`, by `__legacy__/go/core/core.go`, and with none handed it composes whole.

```sh
.artifacts/go/spwn extensions list --json
```

## Read it in five minutes

1. `composition.go`: `Over`, top to bottom: the handle, the keys, checks and the lines of pages collected, the parts of the spaces listed first, the refusal, the pages handed to the space that shows them, the calls. `Spaces` is everything it asks of what stands on it.
2. `contract/extensions.go`: the document of a build: every name in it is an open string.
3. `internal/application/engine.go`: the listing, and `Handle`, the machine a part of the program is handed.
4. `__legacy__/go/core/engine/engine/specs/engine_test.go`: the engine composed with no space. The core composed with its spaces, with nothing and with the specimen, is `__legacy__/go/core/specs/core_test.go`.

## Owns

- The configuration of the program: its one reading, from `configuration.yaml` and the environment, by `internal/infrastructure/process`, and the section each unit is handed. The call `configuration.show` is how a face reads it.
- The order the parts are listed in: the ones of the spaces, its own, then the extensions.
- The handle: what a part of the program can do to a machine, and the refusal of what it did not declare.
- The calls `engine.status`, `extensions.list` and `extensions.show`.
- The judgement of a face: `engine.judge` takes the mark of the extension surface the face is built against, the sha256 of `core/extension/api.txt` that `make generate` writes into the build, and answers whether it can read this engine: under the engine's own mark it can; under any other the two are of two builds, and the engine says so in its own sentence. No mark is older than another. A face draws that verdict as given and never judges it.
- The calls of the program's own life, asked of the `Process` it is handed: `engine.quit` and `engine.restart`, which ask the engine to end, or to start again, once every call it took has answered; a quit touches no machine unless `--stop-machines` asks it to stop each one that runs, and a machine that refuses to stop refuses it as `engine.machine-kept`, in its sentence word for word, and a restart says its plan with `--plan`. `engine.logs` reads the `Log` it is handed, and follows it with `--follow`; every adapter of that port passes the suite `__legacy__/go/core/engine/engine/specs/gatewaytest`'s `Log`, the one of `app/engine` first; `engine.doctor` reads the folder of the program's state and the first program named like Spwn on the PATH its caller sends, never the PATH of the process that answers, and in the engine whether the program that runs the machines lists them. Both write nothing, and their names are listed in `Unheld`, for the command line to answer them in its own process when no engine answers, with no lock taken.
- The program's own uninstall: `engine.uninstall`, listed in `Unheld` too, refuses while an engine answers, then takes away the link the installer made, the folder of the state, the caches and the app, then the items of the service `sh.spwn.next` through the vault's `Forget`, the vault being the one part with a door to the keychain, whose absence or refusal it says under what it left; no other app of the folder is reached, and it says where the disks of the machines are left; the proof on a real home holds every other entry to its mode and its bytes. No `engine.upgrade` exists before V1: the update leaves the port with the memory's migration chain, and both return together (plan amendments 71 and 72).
- The switches: `extensions.on` and `extensions.off` turn an extension for one machine, each one record of the memory, store `extensions.switches`; that a machine renamed takes its switches to its new name (the Go's `CarriedSwitches`) is owed by T2-CORE (its plan row, `__legacy__/go/core/specs/rename_test.go`); a switch of an extension the Machinefile a machine follows names is refused with the line to write there, and any other is written. An extension turns its own by its handle's `Turn`, through the same write, and is answered the file's name where the file wins. What is on is read in the order [the API](../../extension/README.md) writes: the file, then the memory, then on, or off for an extension marked `Opt`. A switch hides an extension from a machine; its grants are unchanged (`specs/engine/switches/switches.test.ts`, `testAnExtensionIsTurnedOffAndOnForOneMachine` and "a switch widens no grant").
- What a machine says it is (plan amendment 159, `design/EXTENSION-ADAPTERS.md`): its facts, its role, its system, its distribution and the ones it is like, its version and its architecture, read with one command through the door every command takes, at the first asking after the machine last started, and kept one row a machine in the refillable store `engine.facts`, so a machine that cannot answer, a stopped one among them, keeps what it said last; one never read says its role and the system its record holds. The parts an extension adapts resolve on them by `core/extension`'s `applies`: a page of an extension that does not apply to a machine is not listed there, its switch is not drawn, and a page or a call of it named for that machine is refused as `engine.not-here` (`specs/engine/facts/facts.test.ts`).
- The read of the owner's preferences file, `~/.config/spwn-next/preferences.yaml`: `preferences.show` says where it is, whether it is there, and each line it does not read with what to write instead, the released program's keys each with where what they held is written now. The file is his: the engine reads it through a door opened on his home at each read, and nothing of the program writes it or keeps a preference in the memory. No preference is read from it yet, so every line is said.
- The declarations of the four commands no engine answers, `engine.open`, `engine.use`, `engine.completion` with its refusal `engine.no-shell`, and `preferences.edit`: the command line binds each itself, and reads its words and its help by it. `use` is the state of one terminal, which the command line keeps; the engine never reads a terminal, and is sent the machine a terminal chose as `--on`.
- The place the engine answers on: the key `socket` of its section, or `engine.sock` in the folder of the program's state, which `core/kernel/configuration` names from the environment the adapter reads.
- The clock: its one reading, by `internal/infrastructure/process`, and the call `engine.beat`, which tells every `Job` the time on a machine. A part of the program never reads the time itself.
- The channels of the program: the calls composed, described and marked by `core/kernel/channel`, with `Guards`, the channels of security whose difference refuses a whole link: `device`, `grants`, `permissions` and `vault`; the closed lists of `core/kernel/page` describe the words and variants a page puts on the wire, and a program whose wire holds a named text or an interface no list declares is refused. Every mark is on [the channels](../../../docs/reference/channels.md), generated.
- The vault, composed on the memory with the names of the machines of this Mac: its calls, and `Core.Deliver`, the delivery of a granted secret to a machine of this Mac, which the part that starts a machine asks. No `vault` call is marked `Far`, so each is local, the hello announces no `vault` channel, and the guard named `vault` refuses a link only when one side announces it.
- The histories: each `History` a part declares is a book of the memory, by `internal/infrastructure/books`: the store `<part>.<history>`, refillable, one row a machine, read by the description of a history under the one line its `History` says, and bounded as it declares. A part whose book would take the name of a store the memory already keeps is refused at composition.
- What the engine tells the owner of, through the watch `engine.notices`, which the one app reads to post each as a notification of macOS: an act that ran 30 s or more, as it ends, told by `Core.Ended`, which the process that holds the engine hands every act with the time it ran alone; and a need at the first reading that lists it, read after each act that ended and every 30 s, once for every watch open. A notice of an act holds its call, how it ended and the code of its failure, never what it was handed; a notice of a need holds its machine and its words, screened of secrets and cut at 240 bytes. The needs listed as a watch opens are not told. The app judges none of it (`__legacy__/go/core/engine/engine/specs/notices_test.go`).
- The folder of the project, opened once through the door of `core/engine/system` as the engine composes, and handed to the spaces as `Given.Files`: a brick reads the project below that folder alone, the folder that was opened whatever is at its path later, and a project that is no folder refuses the program.

## Never

- The name of an extension: `__legacy__/go/app/extensions.go` lists them, and this brick is handed the list.
- The name of a brick of a space: it is handed `Spaces`, and a rule refuses an import of one.
- A rule about a setting, a file or a machine: the brick that owns the noun.
- A way around the API for the core's own bricks: the parts of a space are held like any extension.
- Loading anything while it runs: what is not compiled in and listed is not there.

## What is a seed here

- The section it declares still holds the key that says what runs the machines, which is a word of the Machine space.
- The store's entries are read by `__legacy__/go/core/engine/host` from the project folder, until `primitives/library` opens.
- A history keeps each document as the JSON text it was handed, so its description, `contract/history.go`, judges a list of texts, never what a document holds: the part reads it back. A history is refillable, so a change of what a part remembers owes no step of the memory.
- Nothing beats by itself: the face that holds the engine while the program is open will call `engine.beat` on its timer; until then a person or a proof does.
- The first run of the program on a Mac, and what removes every trace of it, are not written yet.
