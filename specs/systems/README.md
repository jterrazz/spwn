# systems

The systems a machine runs, as models that answer for their programs in proofs, each answer attested by a run on the real system.

## Owns

- The models of the programs spwn runs on a machine, their cases, the fake systems made of them, and what a real run attested.
- Imports nothing of the product: the standard library, and the YAML reader of a case.
- Imported by proofs alone, a `_test.go` file or a `specs/` folder of any unit; never product code.

## Never

- Answers a run no claim covers: that is an error naming the run, never a silent exit status.
- Names a system where a capability belongs: a case needs the program its folder names, a system has that program or not, and a model is never told which system it runs on.
- Lets a model import another: two programs meet in the state.

## What is here

```text
specs/systems/
  program/                               a state, an answer, a claim, a model: what every model is written with
  programs/<program>/model.go            one program, as a function: (state, argv, stdin) -> (answer, new state)
  programs/<program>/cases/*.spec.yaml   one behaviour each, a spec document of the shared test framework:
                                         its fixture laid as the home, runs with their exit and exact streams
  programs/tart/record/                  the recorder: writes a `tart` case's exits and streams from the real
                                         `tart`, run by hand on a Mac, never by the gate
  systems.go                             Ubuntu(), MacOS(): a ground and capabilities; the fake machine a proof boots;
                                         Grounds(), every fixture a case lays, for a proof that starts from one
  case.go                                the reader of a case, and the checks that hold each model to its cases
  pending.txt                            the cases no real run attested yet
  typed.txt                              the proofs that still type what a program answers, each with the
                                         programs whose models it waits for (rule F-08); it only shrinks
  released/                              the released Spwn's whole tree in a home, the one place that names it:
                                         the ground the footprint story of `app/specs/engine_test.go` lays
```

Four programs are modelled: `git config`, a key of the global file, of a section or a subsection, set, added, read back, listed with or without what it includes and unset, and a key set in a file of its own, refused when its folder is not there; `mkdir -p`, a folder made with its parents; `rm -f`, a file removed; and `tart`, on the Mac alone: its machines listed, in names or in JSON, cloned, renamed, deleted and stopped, and what it says to a machine that is stopped, running or not there. A plugin's effect is proved on these systems by `effecttest.Run`, the kit of the plugin API (`core/plugin/specs/effecttest`), which the gate hands each case of a manifest that claims an effect. A machine of the kit of extensions is put on one by `extensiontest.NewMachine(name, extension).On(systems.Ubuntu())`: each command it runs is answered by these models, from the state the runs before it left.

## What holds in it

- A case is one program and one behaviour, in the grammar the shared test framework owns, so the same document runs on the model and, behind a wrapper, on a real system. A run is the words after the program; `env: [HOME=$WORKDIR]` makes the working directory the home, followed by the variables its model sets for a program that finds its files by one of its own (`tart` reads `TART_HOME`, never the home), and the ground is a `fixture:` folder beside the case, never laid by running another program first.
- A case may start a process its model names before its first run, in the framework's mapping form of `serve:`: `- held: { MACHINE: zeta }` holds the lock of that `tart` machine's configuration, as `tart run` does, so the machine is running, and no machine boots.
- A stream is byte for byte, but where a case says `{{iso8601}}`, a moment to the second; and the output of a claim marked `Keyed`, JSON whose members the real program writes in an order it draws each run, is read with each object's members in order (`program.Keyed`), from the model and from the real program alike.
- An expected result is written by the real run alone: a model that disagrees with it is wrong, and a case no real run attested is a line of `pending.txt`. A rule of the tree holds that list, and a line a real run attested leaves it.
- A `tart` case is recorded by `TART_HOME="$(mktemp -d)/.tart" go run ./specs/systems/programs/tart/record <case>`: it lays the fixture in that empty temporary folder, holds each `held` lock by a process of its own, runs the real `tart` with the case's home and `TART_HOME`, and writes back each run's exit and streams, a moment as `{{iso8601}}` and a `Keyed` claim's output in order. It refuses a `TART_HOME` that is unset, the real `~/.tart`, not under the temporary folder, or in a folder a run already wrote into.
- The fast checks, none of which needs a guest or reads a clock: each model answers each of its cases on every system that has what the case needs; every claim is run by a case; a run no claim covers is an error; a model imports no other model.

## Not here yet

- `attested/<system>.yaml`, the rows a real run writes, and `real/`, the member that runs the same cases in a throwaway guest: no real run has happened, so every case waits in `pending.txt`.
- A recorded `tart` case: the 27 were typed from runs of tart 2.42.0 before the recorder existed, so they stay in `pending.txt` until S3-11 re-records them with it on a Mac that has a guest image.
- The silent refusals of git (a key read or unset that the file does not hold exits 1 or 5 and prints nothing): the case grammar refuses a non-zero exit with no stream, so until a `system` kind of the framework takes them, the model answers those runs as unproven.
- The real side of `Keyed`: the fake reads a keyed claim's output in order (`systems.go`, `Machine.Run`), so the real adapter that reads `tart list --format json`, written in S4-02 and S4-03, owes the same `program.Keyed` on what the real `tart` printed before it is held to a case.
- The real runner's `held`: no runner exists yet (S3-11), so nothing holds the same lock on the real side but the recorder, by hand; until the runner holds it, a `held` case is proved on the model alone.
- A booted `tart` machine: a case reaches a running one by `held`, a lock with no guest behind it, so booting a machine that is there, a command run inside one and an address one leased are unproven until a case boots a guest.
- `tart ip` of a bridged guest (S4-01's attack, the HYPOTHESIS of 2026-11-29 that only `--resolver arp` reads its address): a case cannot yet hold a guest's address, which no ground or `held` reaches and no token of the framework stands for, so the case is owed by S4-02 or S4-04.
- The models of the programs the nine proofs of `typed.txt` still answer by `Answer`: `uname`, `osascript`, `sh`, `open`, `gh`, `npm`, `df`, `nproc` and `cat` of `/proc/loadavg`. A load average changes from one read to the next, so its case needs a token of the framework or a ground fact the state names before it can be attested exactly; until then `Answer` stays in the kit for those nine.
- `journeys/<system>/`, where programs meet; the shim on the `PATH` for a proof that runs the built binary, and with it the two `tart` scripts it replaces (`core/machine/machine/specs/standin`, `core/machine/machine/internal/infrastructure/tart/host_test.go`).
