# schema

A document described once: its strict reading, every refusal with its place, and the list of what is supported.

## Owns

- The reader for described documents, including field types, defaults and refusals
  that identify where a value was read.
- [Properties](properties.ts) and the [proofs](proof.ts) a case can claim for a field.
- [Differences](diff.ts) between descriptions.

## Never

- Opens or rewrites a person's file. The caller supplies the input.
- Defines a particular plugin or pack. Its author owns its fields and rules.

## What does the YAML reader accept?

Give [`tree`](tree.ts) one nonempty document of at most 4 MiB. Write values
where they are used. Anchors, aliases, merge keys and duplicate keys are
refused. The separate `treeKept` reader keeps repeated keys for callers that
need both occurrences. See the [reader cases](__tests__/tree.test.ts).

## What changes with a field?

1. Describe it alongside the other fields of the document. Start with [types](types.ts)
   and the [object reader](object.ts).
2. Exercise an accepted value and the relevant failures. The
   [document rules](../../../specs/architecture/__setup__/rules/documents.ts) check each
   claim against the description.
3. Regenerate [schema coverage](../../../docs/reference/schema-coverage.md).
   Inspect both pending checks and the [generated forms](../generator/README.md).
