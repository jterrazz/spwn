# page

The document of a page: fifteen blocks of a closed list, written once for every face that draws one.

## Owns

- [Block kinds](block.ts), [buttons](button.ts) and the [page](page.ts) they form.
- [Navigation](navigation.ts) and the [wire representation](wire.ts) a reader checks.

## Never

- Imports a component or chooses its visual treatment.
- Runs the action named by a button.

A [document](document.ts) can offer at most two next steps in its heading.
The [pattern check](pattern.ts) applies to top-level blocks. Check nested
content separately. A button can ask for confirmation, but the call declaration
supplies the question.

## Where does a new block need to work?

Start with the closed list in [block.ts](block.ts) and its [tests](__tests__/blocks.test.ts).
Check the [reader](read.ts) and each place that draws the document.
The [shared components](../../../ui/components/README.md) own the presentation.
