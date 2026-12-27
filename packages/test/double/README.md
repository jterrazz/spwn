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

- Supplies a runtime dependency to product code or imports product zones
  or extensions. Use the [public entry points](../package.json). A proof
  supplies its own programs.
- Counts a passing emulated run as an observation of the real system.

## What can a passing test miss?

Use [`settled`](src/settle.ts) after each test. An unhandled request can be
refused even if the caller ignores the result. Unread refusals and unclosed
bins fail this check. Catching an exception alone leaves it unread.
Use `messageOf` to observe an expected refusal. The machine's `settle()`
still reports the runs it refused. Close each bin and check its result.

The [virtual clock](src/processes/clock.ts) advances when the test waits on
the machine and no emulated process can run. Its check for concurrent host I/O
is opt-in. Only work passed to `machine.hosted(work)` is counted. A jump with
that work in flight is refused and stops further jumps on that clock.
A bare host timer or operation can remain invisible while time advances.
Reading a program's end counts as waiting only until the test calls
the machine again.

The [await rule](../../../specs/architecture/__setup__/rules/hosted.ts)
follows waits through helpers. Wait only on modeled operations, a kernel,
`machine.hosted`, product code confined to the kernel, or plain data.
A raw promise, dynamic import or runtime timer can fail this check.
For a machine reached only through a specification, the rule examines
the chain's actions. It allows awaiting the builder and chain.

## Where should a new answer be proved?

Add a case alongside [the program](../systems/programs/) and exercise it in
[the emulator specs](../specs/emulator/). A test that needs another program or
state can use [an extension](src/ledgers.ts) with its own cases.

[The generated reference](../docs/reference/README.md) lists the available model.
Regenerate it from the definitions and cases with `make generate`.
The [page test](../specs/emulator/docs/docs.test.ts) checks the result.
Read the attestation or pending status of each case for the system in
question. The two systems include different sets of programs.

## Which data will the emulator accept?

Supply `packageData()` from `@spwn/test/data`. The
[loader](../case/own.ts) supplies a frozen folder. A machine or
[PATH bin](src/face.ts) refuses an object literal, a copy, a spread
or an extension's folder. Keep direct package-data readers and
in-memory builders inside their [permitted locations](../../../specs/architecture/__setup__/rules/emulator.ts).
The [ledger check](src/attested.ts) compares `pending.txt`,
`unattested.txt` and `shaped.txt` with the cases. A matching list does not authenticate
the origin of an attestation.

- An extension supplies `defineExtension` with a folder from
  `readExtensionFolder(path, label)`. [The resolved path](src/data.ts)
  must be `packages/extensions/<domain>/<name>/specs/programs` inside the repository or
  the equivalent in the emulator's own fixtures. Copies and package
  data are refused. Keep `<program>/cases/*.spec.yaml`, the system's
  `attested/<system>.yaml` and both lists there.
- Put models in `packages/extensions/<domain>/<name>/specs/__setup__/programs/`. Use
  `defineProgram`, one answer per scenario, and `defineState` with
  JSON values. Give each a nonempty description. A new state needs
  one definition and a lowercase `<owner>/<name>`. Bare names belong to
  the package.
- A [stand-in](src/programs.ts) goes in the machine's `programs`,
  outside an extension. Declare `by`, `at` and `why` and list its name
  in [declared.txt](../systems/declared.txt), which has a ceiling.
  A stand-in cannot use a reserved host program. Neither kind of
  addition may take over a program the package doubles.

## When does an answer change state?

Use `composeMachine` with a system, data and optional extensions,
programs and seeds. A seed sets values and files relative to the
modeled home. Use clean relative names. Files can specify content,
mode and owner. `run` accepts arguments, input and a caller. A root
call uses `sudo -n` and can fail if the system lacks `sudo`.
`serve` takes a program, process name and environment.

A [scenario](src/define.ts) answers synchronously with matched words,
input and handles to declared states. Keep time, files, networking
and randomness in those states. Undeclared access through a handle
is refused. An answer works on a copy. A refusal or throw before
commit leaves the prior modeled values in place. A returned nonzero
exit is still an answer and can change state.

For a [run](src/machine.ts) under the ledgers, a matching scenario
must be attested on that system or listed as unattested.
Listed answers and declared stand-ins can run with `attested: false`.
Empty commands, absent programs, unmatched arguments or a caller the
scenario does not cover can all cause refusals.

A snapshot records modeled values. Restore refuses a different format
or system and unknown state names. It does not roll back running
processes or sockets. Reset reapplies the system and seeds and
replaces process and socket state.

## When is a process real?

The [emulated kernel](src/processes/programs.ts) models specific starts
of `cat`, `pwd`, `sleep` and `env`. It runs no shell or script. Arguments,
environment, folder, session and input must match supported cases.
Other starts, writes or signals can be refused. A case marked
`real-only: TIER-R` needs the real kernel.

A bin on PATH cannot intercept an absolute program path. Use it with
a built engine only on a [marked guest](../../../docs/guides/test-on-a-real-system.md#what-can-reach-a-real-system).
The `scripted` exception is for tests that pass the bin solely to
their own scripts.
