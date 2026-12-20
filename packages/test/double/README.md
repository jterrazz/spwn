# Emulator

Tests import `@spwn/test/double` to give a machine a system, files, programs and state they can control.

| To change                                           | Read                                                                                |
| --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| What a test can import                              | [Public API](src/index.ts)                                                          |
| How a machine starts, resets or restores a snapshot | [Composition](src/compose.ts)                                                       |
| A program or its state                              | [Definitions](src/define.ts), [programs](src/programs/) and [states](src/states.ts) |
| File and process behavior                           | [File system](src/fs/), [kernel](src/kernel/) and [processes](src/processes/)       |
| Whether a real system agreed                        | [System cases](../systems/README.md) and [attestation](src/attested.ts)             |

## Owns

- The model a test composes with `composeMachine` and the data it accepts.
- The distinction between an answer exercised by a case and a case attested on a
  particular system.

## Never

- Supplies a runtime dependency to product code.
- Counts a passing emulated run as an observation of the real system.

## What can a passing test miss?

Use [`settled`](src/settle.ts) after each test. An unhandled request can be
refused even if the caller ignores the result. Unread refusals and unclosed
bins fail this check.

The [virtual clock](src/processes/clock.ts) advances when the test waits on
the machine and no emulated process can run. Its check for concurrent host I/O
is opt-in. Only work passed to `machine.hosted(work)` is counted. A jump with
that work in flight is refused.

## Where should a new answer be proved?

Add a case alongside [the program](../systems/programs/) and exercise it in
[the emulator specs](../specs/emulator/). A test that needs another program or
state can use [an extension](src/ledgers.ts) with its own cases.

[The generated reference](../docs/reference/README.md) lists the available model.
Regenerate it from the definitions and cases with `make generate`.
