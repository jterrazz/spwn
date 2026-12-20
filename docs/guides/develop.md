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
Apple arm64, including the target libraries and linker.
[CI setup](../../.github/release/setup.sh) records the toolchain.

### Prepare the two workspace packages

The lockfile refers to local archives under `.artifacts/packages/`.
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

## What do I regenerate?

```sh
make generate
git status --short
git diff
```

The [Makefile](../../Makefile) runs the generators for the test systems, API surfaces,
manual, command completions, store and desktop declarations.
Check new files as well as tracked diffs. Change the source of a generated fact
and regenerate. A second run should leave the same files.

Link a new manual page from [the manual](../README.md).
The [reference check](../../specs/architecture/surface/manual.test.ts) compares the pages
to the current declarations. Finish with [the checks for your change](test.md).
