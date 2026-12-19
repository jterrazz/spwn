# Cell

The [test package](../package.json) supplies isolated environments for specs that need real programs.

| Service      | Environment                               | Entry                               |
| ------------ | ----------------------------------------- | ----------------------------------- |
| `cell()`     | One cell per test on a marked Linux guest | [Linux runner](src/linux/real.sh)   |
| `contract()` | A contract suite in a macOS VM            | [Mac runner](src/macos/mac-real.sh) |

## Owns

- The [Linux service](src/linux/cell.ts), [entry](src/linux/enter.sh),
  [inside runner](src/linux/inside.sh) and [native init](native/init/).
- The [macOS convention](src/macos/contract.ts) for running a chain of tests.

## Never

- Imports a product member or the [emulator](../double/README.md).
- Treats the machine of the person running a test as a disposable guest.

## What differs from the host?

Read [the Linux differences](src/linux/differences.txt) before interpreting a result.
Declare the relevant service in the specification and run `make real` or
`make mac-real` in the environment the target requires.
See [Test](../../../docs/guides/test.md) for how to choose a proof.
