# Develop

Take a change from the unit that owns it to a proof another maintainer can run.

1. [Choose the owner](#where-does-the-change-go).
2. [Prepare a Linux bench](#what-do-i-need-in-a-fresh-checkout).
3. [Make one change](#how-do-i-know-it-works).
4. [Refresh and check the manual](#what-do-i-regenerate).

## Where does the change go?

Find the unit in [the map](../reference/map.md). Read its declaration, its README
and the nearest test of the behavior you want.

| Change                                    | Owner                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| A call's inputs, errors or example        | The brick's contract. The [terminal](../../app/cli/README.md) projects it.                                                           |
| A feature the core can do without         | An [extension](../../extensions/README.md) and its entry in [the program](../../app/engine/extensions.ts)                            |
| Something a machine can install           | A [plugin manifest](../reference/plugin-manifest.md) and any effect beside it                                                        |
| A host operation                          | The owning application gateway and an adapter. See [the layer rules](../concepts/architecture.md#what-breaks-if-you-cross-a-border). |
| How the same answer appears in the window | The [desktop](../../app/desktop/README.md) and shared [components](../../ui/components/README.md)                                    |
| A rule about the tree                     | [Architecture specs](../../specs/architecture/README.md) and a fixture that breaks the rule                                          |

Put a permanent machine concept in [core/machine](../../core/machine/README.md).
A [primitive](../../primitives/README.md) can depend only on the kernel among
the core zones. Agent and OS are still drafts. The [source rule](../../specs/architecture/__setup__/rules/oracle.ts)
keeps retired sources in the drafts and excludes their module and workspace files.
[No import or build target](../../specs/architecture/__setup__/rules/drafts.ts)
may use the drafts. Preserve the recorded answers beside the tests and
the [inventory of past cases](../../specs/port/oracle.index).

Add to the [extension API](../../core/extension/README.md) when a living
extension needs the concept. Use that API alone from the core. Give a
plugin a new key only through the [plugin API](../../core/plugin/README.md)
when a manifest needs it. Declare each unit's own configuration section.
In product TypeScript only the [process adapter](../../core/engine/engine/internal/infrastructure/process/environment.ts)
may read environment variables.

A unit's README opens with its declared purpose. If that promise is broader than
the implementation, follow it immediately with a paragraph starting `In this build,`.
The [map generator](../../specs/architecture/surface/__setup__/catalogue.ts) uses
that paragraph for the unit. Name what a living brick owns and
what it never does. An outline gives its contract, imports and callers.
Check [the README rule](../../specs/architecture/__setup__/rules/readme.ts) when adding a unit.

## What do I need in a fresh checkout?

Use an arm64 Linux bench with Git, Make, Node and npm, the Bun in
[.bun-version](../../.bun-version) and the pnpm in [package.json](../../package.json).
The [native door](../../native/door/README.md) needs Cargo and Rust for Linux and
Apple arm64, including `aarch64-unknown-linux-gnu`,
`aarch64-apple-darwin` and `rust-lld`. The Makefile's `bun` prerequisite
refuses a different Bun version.
[CI setup](../../.github/release/setup.sh) records the toolchain.
Without `gitleaks` on your `PATH` the lint reads only a few patterns for secrets, and says so.
CI [installs it](../../.github/release/gitleaks.sh) and refuses to go without.

### Prepare the two workspace packages

The lockfile refers to local archives under `.artifacts/packages/`.
This revision uses `@jterrazz/typescript` 12.4.0 from `cdbad656` and
`@jterrazz/test` 19.2.0 from `4382d2f3`.
If the bench has the two verified archives for this revision, put them there.
Otherwise build them from the revisions in [the package script](../../.github/release/packages.sh).
Use an empty temporary directory for the two checkouts.

```sh
RUNNER_TEMP="$(mktemp -d)" bash .github/release/packages.sh
```

The script checks both sums on Linux. Stop if either check fails.
Resolve the package or toolchain mismatch before installing.

### Install and build the native dependency

Run from the root of the checkout.

```sh
make install
make door
```

The install uses the frozen lockfile. Build the door before running a test
that loads the system or generating pages from the program.

## How do I know it works?

1. Write a focused failing spec. Use the same fake as the nearest test and check
   the failure describes the behavior you intend to change.
2. Change the owner. Keep public declarations, failure messages and examples together.
   Run the spec again and check the result, including what stayed untouched.
3. For an extension, check its [public surface](../reference/extension-api.md).
   For a plugin, check the [manifest cases](../../core/plugin/specs/schema/manifest.cases.yaml).
4. Run the relevant [proofs](test.md). Use `make fix` for automatic repairs and
   inspect its full diff before keeping them.

Write product code without commentary unless a detached `// invariant:` or `// value:`
block explains a constraint the code cannot express. Put the reason for a change in Git.
Use [the decision index](../reference/decisions.md) for choices that need a record.

### Names

Name a file or a folder for the subject it holds, as `tree.ts` or `fields.ts`.
The lint refuses `utils`, `helpers`, `types`, `common` and their like in every folder.

## What can a Linux build miss?

`make lint` and `make skeleton` both run `make darwin`. A Linux-only
build cannot establish that the programs ship on Apple arm64. The
[bundle check](../../specs/shipped/__setup__/unproved.ts) refuses
`specs/` or `fake/` inputs. Missing system symbols can break the
[native cross-link](../../native/door/README.md#why-are-two-builds-tested).
Test the linked door, desktop and Swift code in a
[disposable macOS VM](test.md#what-needs-a-macos-vm).

For an engine built separately, `make sign PROGRAM=<file>` uses the
engine signing rule. Sign the native addon before embedding it. Check
[signing and keychain limits](../concepts/trust.md#what-does-the-build-check)
before keeping real values with a build. A successful build alone
does not establish that its successor can read them.

## What do I regenerate?

```sh
make generate
git status --short
git diff
```

The [Makefile](../../Makefile) runs the generators for the test systems, API surfaces,
manual, command completions, store and desktop declarations.
Check new files as well as tracked diffs. Change the source of a generated fact
and regenerate. Commit the generated files with their sources.
A second run should leave the same files.

Link a new manual page from [the manual](../README.md).
The [reference check](../../specs/architecture/surface/manual.test.ts) compares the pages
to the current declarations. Finish with [the checks for your change](test.md).
