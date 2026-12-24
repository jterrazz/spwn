# architecture

The rules of the tree, each a border with the fixtures that prove it bites, and the pages generated from them.

| To trace                             | Start with                                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| A unit or declaration                | [Tree](__setup__/tree.ts) and [repository rules](__setup__/catalogue.ts)                          |
| The dependency behind a refusal      | [Graph](__setup__/graph.ts) and [layers](__setup__/layers.ts)                                     |
| A rule's failure on a sample tree    | [Fixtures](bites/) and [fixture reader](__setup__/bites.ts)                                       |
| A change to an API or generated page | [Surface checks](surface/)                                                                        |
| What the lint really read            | [Toolchain](toolchain/), each source held to the passes that opened it                            |
| What the menu bar's panel can read   | [Panel](panel/), its Swift reader held to the engine's contracts                                  |
| Which tests no job of CI runs        | [Played](played/), each silent file named with who runs it and why, and when a job asks for a Mac |
| An existing exception or count       | [Baseline](baseline.txt), [limits](ceilings.txt) and [their checks](ceilings/)                    |

## Owns

- Checks that read this repository as a tree of declared units and dependencies.
- The fixtures and exact reports that show when a rule fires.
- [Generating](surface/__setup__/generate.ts) public API declarations and the
  [reference pages](../../docs/README.md#reference).

## Never

- Decides a product behavior by adding an exception for one implementation.
- Replaces a runtime proof with a check that a file exists.

## How do I change a rule?

1. Find the rule in the catalogue. Give it a failing fixture that isolates the
   boundary and a passing case close to it.
2. Check that the failure names the right unit and the action that would fix it.
   Preserve exact reports unless the wording itself is changing.
3. Exercise the [repository](rules/repository.test.ts) as well as the fixtures.
   Remove stale allowances when the corresponding exception disappears.

For an import refusal see [the layer order](../../docs/concepts/architecture.md#what-breaks-if-you-cross-a-border).
[The test guide](../../docs/guides/test.md) gives the checks to run.

## Which checks apply where?

[The graph](graph/) reads TypeScript imports and member exports.
[V-01](__setup__/anatomy.ts) checks brick layout. The zone layer maps
enforce the [import direction and adapter separation](layers/) of I-05
and I-08. A repository check alone does not run the toolchain's checks.

| Rules                                               | Boundary                                                                                                                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [K-01](__setup__/rules/environment.ts)              | Product environment reads belong to the configuration adapter.                                                                                                                 |
| [K-02 and K-05](__setup__/rules/configured.ts)      | Declared configuration keys cannot double as setting names or Machinefile keys. Keep channel files under their own leaf. These checks cover declarations and recognized paths. |
| [W-01 and W-04](__setup__/rules/root.ts)            | Use the system root port for administrator work. Keep the SSH agent in the link.                                                                                               |
| [W-06](__setup__/rules/programs.ts)                 | Name `curl`, `nc`, `du`, `defaults` and `killall` by their path, or in a script that sets its folders first.                                                                   |
| [R-01 to R-03 and R-07](__setup__/rules/sandbox.ts) | Keep the cell harness out of the product and independent of workspace members. Only the harness reads its box. Only the designated workflow can mark a runner.                 |
| [R-04 to R-06](__setup__/rules/realtests.ts)        | Keep real suite work inside the suite, give each cell test a distinct name and use the folders provided by the test service.                                                   |
| [R-08](__setup__/rules/leftovers.ts)                | Remove what a proof makes with something that runs: no `exit` listener, no hook of a shared module and no folder outside the one of its run.                                   |

### Which files have special restrictions?

- [I-27](__setup__/rules/oracle.ts) keeps source files of the retired
  implementation in the draft tree. It refuses `go.mod`, `go.sum` and
  `go.work` even there.
  [I-32](__setup__/rules/drafts.ts) keeps draft imports out of the
  program and references out of non-comment Makefile lines.
- [I-33](__setup__/rules/words.ts) checks identifiers in `packages/test`.
  Avoid `sandbox`, `mock`, `fake`, `stub`, `world`, `shim` and `kit`,
  including plurals, and words beginning with `simulat`.
- [I-34](__setup__/rules/oldprogram.ts) checks retired names in paths
  and text. It excludes drafts and build artifacts, the two lists and
  two recorded files, and discounts recognized replay data. Each
  remaining exception needs a path and known lot in the [list](../port/station-words.txt).
  Remove a stale line. This count cannot increase.
- [I-35 and I-36](__setup__/rules/guard.ts) reserve `spwn-supervise` in
  non-test zone scripts for [the plan child](../../core/engine/system/internal/application/root/steps.ts).
  Its request and step types have an allowed field list with no guard
  path. Their `input` is [bounded bytes](../../core/engine/system/specs/root/child/input.test.ts)
  for the step's standard input. Nothing is resolved from it. The native door has a 2,460-line Rust budget, excluding `target`,
  `tests` and `*_test.rs` in the rule's scan.
- [I-38](__setup__/rules/private.ts) refuses the names of the maintainer's
  own machines, roles and fleet, in paths and text. The file holds their
  digests. A refusal says the file and the line, never the name, and
  gives the invented ones to write. A name joined from two strings by a
  program is not seen.
- [I-39](__setup__/rules/commands.ts) refuses a sentence of `core/`,
  `extensions/`, `primitives/`, `app/cli/`, `app/engine/` or the window that
  shows a command without its program. A command is one a brick publishes, or
  one word of `app/cli/commands.yaml`, shown alone or with its options, as
  `reset --record`. A `contract/`, a `new Mode` and the `question` of a call
  write `spwn`, which [the name of the program](../../core/kernel/program/README.md)
  fills. Any other sentence writes `${program}`, so a literal `spwn` before a
  command is refused there. A `fix` or a `repair` that is a command whole is
  read as one. It reads what is written, never a command a function returns.
- [I-40](__setup__/rules/referenced.ts) refuses a command shown after the
  program's name, in those same sentences, in the plugins of the store and in
  the guides,
  when the [reference](../../docs/reference/commands.md) has no such command or
  no such option of it. A command of a developer, which the reference leaves
  out, is held to its inputs in the [command line](../../app/cli/commands.yaml),
  or to the usage its brick's guide prints.
  What a person named a thing, as in a folder named `spwn notes`, is not judged.

### What must a call declare?

The [contract checks](contracts/) inspect declared values.
[W-03](__setup__/declared/confirmed.ts) requires `acts`, `confirm`, `plans`
or `reads`. A listed destructive verb needs a confirmation function to
explain the loss. A listed change marked `reads` needs a reason in
`readsThough`. [W-05](__setup__/declared/planned.ts) requires a call marked
`acts` or `confirm` to have a reason in `unplanned` for answering no plan. [L-21](__setup__/declared/pathed.ts) requires `here`
for a marked path. A remote call with a place-like input needs `here` or
a written exception in `notAPlace`. These checks cannot prove what a
handler does. Exercise the [declaration fixtures](declarations/) as well.

The [API emitter](surface/__setup__/emit.ts) uses `isolatedDeclarations`.
[Surface checks](surface/surface.test.ts) compare each `api.txt` byte
for byte. A name exported by both extension entry points must be the same
declaration or a [listed pair](surface/twins.txt). Check the [change cases](surface/changes.test.ts)
before changing a type or literal. Run `make generate` and review the diff.

## Is the tree ready to release?

A ceiling says a debt does not grow. `make readiness` says whether one remains. It lists
[each gap](readiness/__setup__/readiness.ts) and stays red until none is left.
What a decision dropped is counted apart. Pass JUnit reports in `REPORTS`:

- `.artifacts/reach/tests.xml`, which `make test` writes, names the tests this system skips;
- the reports of `make real` make the suites of another host count as run.

A proof counts only for a case that passed. A failed case is a gap, and so is
one skipped everywhere. It is a local check, outside `make check` and CI.

## Which counts may change?

[The measurements](__setup__/ceilings.ts) must match every
`<name> <ceiling|floor> <count>` in `ceilings.txt`. The [comparison](../__setup__/branch.ts)
reads it where the branch last took `origin/main`. If the file is absent there,
[the test](ceilings/ceilings.test.ts) skips the direction comparison.

- [Baseline entries](__setup__/bites.ts) give the rule, file, count,
  lot and reason. Both extra crossings and stale counts fail. The
  ceiling counts crossings. Pending CLI and extension stories include
  obligations covered only by a closed-app result.
- Ceilings for outstanding work, including untranslated calls and tests,
  can fall. The floor for passing story files can rise. Do not reverse a direction or remove a count still measured.
  The sum of ordinary debt cannot grow, even across renames.
- [Exceptions](__setup__/debts.ts) let specified counts of
  dropped cases, stories, entries and documented differences rise with
  the required citations. These and patches are outside the sum. The
  retired-name and channel lists also sit outside it and cannot grow.
- I-10 requires a full [patch record](patched.txt) per patched dependency.
  Give the name, exact version, lowercase SHA-256 of the patch, decision
  ID and numeric change reference. [The rule](__setup__/rules/patched.ts)
  rejects a missing file, a changed version or digest, an incomplete
  line or a stale entry.
