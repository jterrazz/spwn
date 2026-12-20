# Test

Choose the smallest proof that can detect the mistake, then run the checks for the surfaces you changed.

| What changed                       | Start with                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| A rule, call or adapter            | [The nearest spec](#how-do-i-prove-one-change)                                 |
| A command people type              | [A terminal story](#how-do-i-prove-one-change)                                 |
| A plugin or document field         | [A case against the reader or fake systems](#what-does-an-effect-case-prove)   |
| The manual or a generated page     | [The documentation checks](#how-do-i-check-the-manual)                         |
| Several units or a shipped program | [Linux checks](#what-runs-on-linux) and [the macOS VM](#what-needs-a-macos-vm) |

## How do I prove one change?

[Prepare the checkout](develop.md#what-do-i-need-in-a-fresh-checkout) first.
Use a disposable home and the doubles supplied by the spec. Keep tests away from
a person's keychain, SSH files, system permissions and machines.

- Put a unit test beside its module in `__tests__/` and shared proofs or fakes
  under the owner's `specs/`. Use the root `specs/` for work across units.
- Mark the setup with `// Given -` and the expected outcome with `// Then -`.
  Break a new guard once and check that it fails for the intended reason.
- Keep expected output exact. Change it when the words themselves are part of the change.

Run a Bun spec by its path. Run a CLI story through the CLI project.
These examples check a generated flag and a refusal that must leave the disk alone.

```sh
bun test app/cli/specs/command/reference
pnpm --filter @spwn/cli run test specs/stories/machines/rebuild-unavailable.spec.yaml
```

The [CLI project](../../app/cli/studio.config.ts) normally selects the
[passing stories](../../specs/port/stories-passing.txt). Include a new passing story there.
The [coverage checks](../../specs/architecture/ceilings/) keep gaps from growing.

## What does an effect case prove?

A [schema case](../../core/plugin/specs/schema/manifest.cases.yaml) gives the reader a
small document, expected refusals and the claims the example exercises.
For a manifest, an `effect` claim also needs the [document rule](../../specs/architecture/__setup__/rules/documents.ts)
to find the expected behavior on [fake systems](../../packages/test/systems/README.md).
The first applicable case handles the document.

| Case                                                                        | What the proof checks                                                                                                                                                                                         |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Checks](../../core/machine/overview/specs/overview/__setup__/checked.ts)   | A known command and its possible outputs map to the declared values.                                                                                                                                          |
| [Defaults](../../core/machine/plugin/specs/plugin/__setup__/defaulted.ts)   | The plan writes the right keys, types and values and restarts the known readers.                                                                                                                              |
| [Other plugins](../../core/machine/plugin/specs/plugin/__setup__/pinned.ts) | A setting with an effect goes to the [set and undo proof](../../core/plugin/specs/effecttest/proof/__setup__/effecttest.ts). Otherwise an install step must ask for the pinned version on a supported system. |

For a setting that accepts arbitrary text, `proves` exercises values supplied
by its own case. A pack has no effect runner.
[Schema coverage](../reference/schema-coverage.md) separates proved claims from pending ones.

A passing fake establishes behavior against that model. Use the [system cases](../../packages/test/systems/README.md)
to check where a real run has attested the model.

## How do I check the manual?

Use a Linux checkout with full history. The [ledger test](../../specs/port/ledger/ledger.test.ts)
reads past merges and compares a stored checksum with `origin/rework/skeleton`.
If you cloned only `main`, fetch that remote branch too.

Run these checks from the root of the checkout.

```sh
bun test specs/architecture/rules/repository.test.ts specs/port/ledger
make generate
bun test specs/architecture/surface app/cli/specs/command/reference
make lint
```

Inspect `git status --short`. Regeneration can repair a stale page before the test reads it.
To detect drift in a checkout, run the surface test before regenerating as well.
The lint target checks layout, links, Markdown, types and other repository rules.
It also builds the macOS programs.

## What runs on Linux?

Use the bench's shared wrapper for light runs and its full gate for `make check`.
Keep the full run out of a shared session.

| Target          | Scope                                                                      |
| --------------- | -------------------------------------------------------------------------- |
| `make test`     | The door and its Cargo tests, the Bun suites and the members' test scripts |
| `make stories`  | Desktop stories and visual comparisons in a browser                        |
| `make check`    | Lint, test and stories                                                     |
| `make skeleton` | The Darwin build, lint, door tests and Bun suites                          |
| `make build`    | The Darwin build for arm64                                                 |

The [Check workflow](../../.github/workflows/check.yaml) runs lint, test and build
on pushes and pull requests to `main`. Run desktop stories separately for a window change.

### When do I need another environment?

- Use `make real` for cell specs in a marked Linux guest. `make mac-real` covers the
  contract suites in a macOS VM. See [the cell](../../packages/test/cell/README.md).
- `make kernel-cases`, `make guest-adapters` and `make port-ssh` have their own guest
  restrictions. Read the [targets](../../Makefile) before selecting a runner.
- `make fleet-target` and `make library-target` report refusals on the fake systems.
  Compare the refusal lists and counts with the same targets on the base commit.
- Use `make weight` on a marked Linux guest and `make mac-weight` in a macOS VM
  to check the [budgets](../../specs/shipped/weight/budgets.txt) of the shipped
  programs. Inspect `.artifacts/weight/`. A missing measurement or an exceeded
  budget fails the check. Compare measurements on the same kind of guest.

## What needs a macOS VM?

Use a disposable build VM with the same revision and dependencies as the Linux checkout.
Changing `HOME` alone cannot isolate the desktop. WebKit can still write in the
signed-in user's Library. The [footprint tests](../../app/desktop/native/src/footprint_test.rs)
inspect the host's own source and cannot account for everything its dependencies write.
Supply the Linux build's `.artifacts/door/shipped/` at the same path.
Run `make -k mac` in the VM. The target checks that it is running in a virtual machine.

| Target        | What it exercises                                                                |
| ------------- | -------------------------------------------------------------------------------- |
| `mac-test`    | The Bun suites with a door built on macOS                                        |
| `mac-door`    | The system brick through the door linked on Linux, then restores the local build |
| `mac-stories` | The CLI project                                                                  |
| `mac-native`  | Cargo tests of the door and native desktop with the Next frontend built          |
| `mac-menubar` | Swift menu bar stories and panel placement                                       |

A Linux cross-build alone leaves these behaviors untested.
Record the revision, environment, commands, results and any checks still outstanding.
