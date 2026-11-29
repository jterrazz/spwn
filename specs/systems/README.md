# systems

The systems a machine runs, as models that answer for their programs in proofs, each answer attested by a run on the real system.

## Contract

- Owns: the models of the programs spwn runs on a machine, their cases, the fake systems made of them, and what a real run attested.
- Imports: nothing of the product; the standard library, and the format of a case, which the shared test framework owns.
- Imported by: proofs alone, a `_test.go` file or a `specs/` folder of any unit; never product code.

## The plan

Nothing here runs yet. The folders below are the ones the first program will land in.

```text
specs/systems/
  programs/<program>/model.go            one program, as a function: (state, argv, stdin) -> (stdout, exit, new state)
  programs/<program>/cases/*.spec.yaml   one behaviour each: a ground, runs with their exit and exact streams, the files left
  journeys/<system>/*.spec.yaml          a short list per system, where programs meet
  systems.go                             Ubuntu(), MacOS(): a ground and capabilities
  attested/<system>.yaml                 written by the real run alone
  pending.txt                            the cases no real run attested yet
  real/                                  the TypeScript member that runs the same documents in a guest
```

## What holds in it

- A case is one program and one behaviour. Its ground is laid as state, never by running another program first.
- A model never imports another model: two programs meet in the state, whose shape is attested once on each side.
- A difference between systems is a capability a case needs (`needs: [git]`), never the name of a system.
- One model has two doors: a function called in process, and a shim on the `PATH` for a proof that runs the built binary.
- An expected result is written by the real run alone: a model that disagrees with it is wrong, and a case no real run attested is a line of `pending.txt`.
- Nothing answers unless it is declared and attested: a command no model claims is an error that names the command.
