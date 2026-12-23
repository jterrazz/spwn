# Cell

The [test package](../package.json) supplies isolated environments for specs that need real programs.

| Service      | Environment                               | Entry                               |
| ------------ | ----------------------------------------- | ----------------------------------- |
| `cell()`     | One cell per test on a marked Linux guest | [Linux runner](src/linux/real.sh)   |
| `contract()` | One chain at a time in a marked macOS VM  | [Mac runner](src/macos/mac-real.sh) |

## Owns

- The [Linux service](src/linux/cell.ts), [entry](src/linux/enter.sh),
  [inside runner](src/linux/inside.sh) and [native init](native/init/).
- The [macOS convention](src/macos/contract.ts) for running a chain of tests.

## Never

- Imports a workspace member. Neither product code nor the
  [emulator](../double/README.md) may import this harness.
- Treats the machine of the person running a test as a disposable guest.

## What differs from the host?

**Use only designated disposable guests.** The Mac runner tries to
remove `/private/tmp/spwn-m-*` and related test keychains and unload
`com.spwn.test.*` jobs across the VM account before routing tests
and again on exit. The runner uses a lock, but an interrupted sweep
or a failed cleanup can leave resources behind. The contract check
requires a VM and the guest marker. The sweep can start before
individual chains get a chance to check. A chain has a private
folder, keychain file and job label. A change to the keychain search
list or a failure to read it can fail the chain.

Read [the Linux differences](src/linux/differences.txt), or [those of a GitHub runner](src/linux/differences-runner.txt), before interpreting a result.
Declare the relevant service in the specification and run `make real` or
`make mac-real` in the environment the target requires.
The Linux runner enters a cell for each selected test name. A worker
failure, no passing tests or a mismatch between declared and run
counts fails the run. Follow the [harness rules](../../../specs/architecture/__setup__/rules/sandbox.ts)
and the [suite rules](../../../specs/architecture/__setup__/rules/realtests.ts).
Use unique names and obtain folders from the service. Keep test work
inside the suite. Only the designated workflow can mark a runner.

See [Test](../../../docs/guides/test.md) for how to choose a proof.
