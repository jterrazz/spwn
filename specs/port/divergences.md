# Divergences

Every deliberate difference between the port and its oracle, the Go frozen at `c4ea7bd6c`: one row each, with the plan row that asked for it and the test that is red on the oracle's answer.

## The oracle's own rules

| Rule                                                                                             | The oracle at `c4ea7bd6c`                                                                                            | Now                                                                                                                                                   | Asked by                                                              | Red on the oracle's answer                                            |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| V-01, a brick holds only the names of the anatomy (`specs/architecture/skeleton/v01_anatomy.go`) | refuses `package.json`, `studio.config.ts` and `tsconfig.json` at the roots of `core`, `extensions` and `primitives` | allows exactly those three names at exactly those three roots, and still refuses a fourth name there and the three names anywhere else (its fixtures) | `PLAN-TS-2026-12-01.md` section 10, amendments 1 and 2 (T0-WORKSPACE) | `TestTheRepositoryKeepsEveryRule` on the tree whose zones are members |
