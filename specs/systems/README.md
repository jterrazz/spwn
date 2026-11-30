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
  systems.go                             Ubuntu(), MacOS(): a ground and capabilities; the fake machine a proof boots;
                                         Grounds(), every fixture a case lays, for a proof that starts from one
  case.go                                the reader of a case, and the checks that hold each model to its cases
  pending.txt                            the cases no real run attested yet
```

Three programs are modelled: `git config`, a key of the global file, of a section or a subsection, set, added, read back, listed with or without what it includes and unset, and a key set in a file of its own, refused when its folder is not there; `mkdir -p`, a folder made with its parents; and `rm -f`, a file removed. A plugin's effect is proved on these systems by `effecttest.Run`, the kit of the plugin API (`core/plugin/specs/effecttest`), which the gate hands each case of a manifest that claims an effect.

## What holds in it

- A case is one program and one behaviour, in the grammar the shared test framework owns, so the same document runs on the model and, behind a wrapper, on a real system. A run is the words after the program; `env: [HOME=$WORKDIR]` makes the working directory the home, and the ground is a `fixture:` folder beside the case, never laid by running another program first.
- An expected result is written by the real run alone: a model that disagrees with it is wrong, and a case no real run attested is a line of `pending.txt`. A rule of the tree holds that list, and a line a real run attested leaves it.
- The fast checks, none of which needs a guest or reads a clock: each model answers each of its cases on every system that has what the case needs; every claim is run by a case; a run no claim covers is an error; a model imports no other model.

## Not here yet

- `attested/<system>.yaml`, the rows a real run writes, and `real/`, the member that runs the same cases in a throwaway guest: no real run has happened, so every case waits in `pending.txt`.
- The silent refusals of git (a key read or unset that the file does not hold exits 1 or 5 and prints nothing): the case grammar refuses a non-zero exit with no stream, so until a `system` kind of the framework takes them, the model answers those runs as unproven.
- `journeys/<system>/`, where programs meet; the shim on the `PATH` for a proof that runs the built binary.
