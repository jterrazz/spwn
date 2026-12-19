# architecture

The rules of the tree, each a border with the fixtures that prove it bites, and the pages generated from them.

| To trace                             | Start with                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| A unit or declaration                | [Tree](__setup__/tree.ts) and [repository rules](__setup__/catalogue.ts)       |
| The dependency behind a refusal      | [Graph](__setup__/graph.ts) and [layers](__setup__/layers.ts)                  |
| A rule's failure on a sample tree    | [Fixtures](bites/) and [fixture reader](__setup__/bites.ts)                    |
| A change to an API or generated page | [Surface checks](surface/)                                                     |
| An existing exception or count       | [Baseline](baseline.txt), [limits](ceilings.txt) and [their checks](ceilings/) |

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
