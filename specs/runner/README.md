# runner

The gate as one command on one bench: each suite is kept as a pass under a key declared from the brick graph, and reused while what the key names is unchanged.

| File                  | Holds                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `__setup__/suites.ts` | the suites: one `brick-test` per brick that holds tests, then the gate's suites that belong to no brick                |
| `__setup__/inputs.ts` | the brick graph read from the `brick.yaml` files, and a suite's declared inputs                                        |
| `__setup__/facts.ts`  | the fixed part of every key: the pinned Bun, the toolchain packages, the lockfile, the runner's own tree and the epoch |
| `__setup__/tree.ts`   | the commit's tree as git holds it, and each input valued from it                                                       |
| `__setup__/store.ts`  | the kept passes, by suite, fixed key and digest of the inputs, with the flaky rule                                     |
| `__setup__/job.ts`    | one suite run from a clean clone, with its declared inputs                                                             |
| `__setup__/gate.ts`   | the plan (hit or run), the record of a result and the report                                                           |
| `__setup__/run.ts`    | the program `make run` runs                                                                                            |
| `epoch`               | the number to bump by hand to drop every kept pass at once                                                             |

## What a key holds

A pass is kept under two keys, both DECLARED, none measured:

- **The fixed key**: the suite and its command; the Bun `.bun-version` pins; the sha256 of each toolchain package in `.artifacts/packages`; the lockfile; the runner's own tree; the epoch. A change of any one reruns every suite.
- **The inputs**: for a brick's suite, the folders of its brick and of every brick in its transitive `needs`, tests included, each valued by git's tree id; for a suite that belongs to no brick (lint, the rest of the tests, the oracle, the differential, the stories), every path of the root but `docs/`.

A later tree reuses the pass only when every input is valued exactly as before. A change in a brick's transitive needs reruns its suite, a change in an unrelated brick reuses it, and a change in `docs/` reuses every suite.

## What the key cannot see

A suite that reads a file its key does not name is wrong in its declaration, and the cache would serve it stale. A brick's tests read their own folder and their needs, and the shared helpers and fixtures under `specs/` are not in a brick's key.

## Why a hit cannot hide a red

- A run is kept only when it began in a clone equal to its commit, cleaned of every file git does not hold, with the cache on.
- Only passes are reused. A failure is counted, never reused, and it poisons every kept pass whose inputs match its tree.
- A flaky suite is reused only after two passes on the same inputs and none failed.

## Running it

`make run [CACHE=off] [SUITES=lint,brick/core/kernel/call] [STORE=<folder>]` runs the suites one after the other in a clone equal to its commit, from a clean clone each, with its store in `~/.cache/spwn-tests`. `make check` and the gate scripts stay the uncached verdict.
