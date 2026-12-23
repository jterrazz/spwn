# Develop

Set up a checkout, make one change, and hand back something another person can run.

You need a Linux machine on arm64. A Mac can build the app, but the everyday loop runs on Linux, because the
tests must never touch a real person's keychain or machines.

## What do I need in a fresh checkout?

- Git, Make, Node and npm.
- The Bun named in [`.bun-version`](../../.bun-version). The Makefile refuses any other.
- The pnpm named in [`package.json`](../../package.json).
- Cargo and Rust with the targets `aarch64-unknown-linux-gnu` and `aarch64-apple-darwin`, and
  `rust-lld`, for the [native door](../../native/door/README.md): the small library that asks the system what
  Bun cannot.
- `gitleaks` on your `PATH`, if you can. Without it `make lint` looks for only a few kinds of secret,
  and says so. CI [installs it](../../.github/release/gitleaks.sh) and refuses to go without.

[The setup script of CI](../../.github/release/setup.sh) has the exact versions.

### Prepare the two workspace packages

The lockfile reads two packages from local archives, in `.artifacts/packages/`. Build them first, or put
archives you already verified there:

```sh
RUNNER_TEMP="$(mktemp -d)" bash .github/release/packages.sh
```

The [script](../../.github/release/packages.sh) builds each package from a fixed revision and checks both sums.
If a check fails, stop: something in your toolchain differs.

### Install and build the native part

```sh
make install
make door
```

`make install` keeps to the lockfile. Without `make door`, any test that loads the system fails, and so
does generating the pages.

## Where does the change go?

Say you want the ports page to show one more column. [The map](../reference/map.md) leads to
`extensions/ports`. Read its declaration, its README and the nearest test before you write.

| You change                          | Its owner                                                                                                                              |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| A call's inputs, errors or example  | The contract of its brick. The [terminal](../../app/cli/README.md) follows it                                                          |
| Something the core can live without | An [extension](../../extensions/README.md), and its line in [the program](../../app/engine/extensions.ts)                              |
| Something a machine can install     | A [plugin manifest](../reference/plugin-manifest.md), and any effect beside it                                                         |
| An operation on the system          | The gateway of the unit that needs it, and an adapter. See [the layers](../concepts/architecture.md#what-breaks-if-you-cross-a-border) |
| How an answer looks in the window   | The [desktop](../../app/desktop/README.md) and the shared [components](../../ui/components/README.md)                                  |
| A rule about the repository         | The [architecture specs](../../specs/architecture/README.md), with a fixture that breaks the rule                                      |

- **A lasting idea about machines** goes in [core/machine](../../core/machine/README.md).
- **A [primitive](../../primitives/README.md)** may depend on the kernel, and on no other zone of the core.
- **A new name in the [extension API](../../core/extension/README.md)** waits until a living extension needs
  it. A new key of a [plugin](../../core/plugin/README.md) waits until a manifest does.
- **Environment variables** are read in one place, the
  [process adapter](../../core/engine/engine/internal/infrastructure/process/environment.ts). Everything
  else declares a configuration section.
- **`__drafts__/` is not part of the build.** [Nothing may import it](../../specs/architecture/__setup__/rules/drafts.ts).
  Sources that were retired [stay there](../../specs/architecture/__setup__/rules/oracle.ts), and the answers
  recorded from them stay beside the tests, with [their index](../../specs/port/oracle.index).

### Write the README of a unit

It opens with the unit's declared purpose, word for word. If the code does less than that, add a paragraph right
after it that starts with `In this build,`. [The map](../../specs/architecture/surface/__setup__/catalogue.ts)
then shows that paragraph.

A living brick says what it owns and what it never does. An outline says its contract, what it imports and who
calls it. [A rule](../../specs/architecture/__setup__/rules/readme.ts) checks this.

## How do I know it works?

1. **Write a test that fails.** Use the same fake as the nearest test. Check that the failure describes the
   behavior you want to change.
2. **Change the owner.** Keep the declaration, the failure message and the example together. Run the test
   again, and look at what stayed the same too.
3. **Check what others see.** For an extension, its [public surface](../reference/extension-api.md). For a
   plugin, the [manifest cases](../../core/plugin/specs/schema/manifest.cases.yaml).
4. **Run the [proofs for your change](test.md).** `make fix` repairs what a tool can. Read its whole diff
   before you keep it.

In product code, write a comment only when a constraint does not show in the code. Start it with
`// invariant:` or `// value:`, apart from the code. The reason for a change goes in Git. A choice that shapes
the product gets a [decision record](../reference/decisions.md).

### Names

Name a file or a folder for the subject it holds, as `tree.ts` or `fields.ts`.
The lint refuses `utils`, `helpers`, `types`, `common` and their like in every folder.

## What can a Linux build miss?

`make lint` and `make skeleton` build the macOS programs too, through `make darwin`. That proves they compile. It
does not prove they run on a Mac.

- [Missing system symbols](../../native/door/README.md#why-are-two-builds-tested) can break the native library.
  Test the door, the desktop and the Swift code in a
  [throwaway macOS VM](test-on-a-real-system.md#what-needs-a-macos-vm).
- The [bundle check](../../specs/shipped/__setup__/unproved.ts) refuses a program that carries anything from
  `specs/` or `fake/`.
- An engine you build apart is signed with `make sign PROGRAM=<file>`. Sign the native addon before it goes in.
- A build that works does not prove the next one can read the values it kept. Read
  [the limits of signing](../concepts/trust.md#what-does-the-build-check) before you keep a real value.

## What do I regenerate?

Several files are written from others: the reference pages, the API surfaces, the store, the shell completions, the
desktop's declarations. After you change a source, write them again:

```sh
make generate
git status --short
git diff
```

Read the new files as well as the changed ones, then commit them with their source. A second run changes nothing.
Never fix a generated page by hand: the next run would undo it, and
[a test](../../specs/architecture/surface/manual.test.ts) compares the two.

A page you write yourself needs a link from [the manual](../README.md).

## Next

- [Test](test.md) helps you choose the smallest proof of your change.
- [Architecture](../concepts/architecture.md) explains the borders you may have just met.
