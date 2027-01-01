# schema

A document described once: its strict reading, every refusal with its place, and the list of what is supported.

## Owns

- The reader for described documents, including field types, defaults and refusals
  that identify where a value was read.
- [Properties](properties.ts) and the [proofs](proof.ts) a case can claim for a field.
- [Differences](diff.ts) between descriptions.
- [One change](amend.ts) made to the text of a document, by its lines.

## Never

- Opens or writes a person's file. The caller supplies the text and keeps
  or discards the text it gets back.
- Defines a particular plugin or pack. Its author owns its fields and rules.

## What does the YAML reader accept?

Give [`tree`](tree.ts) one nonempty document of at most 4 MiB. Write values
where they are used. Anchors, aliases, merge keys and duplicate keys are
refused. The separate `treeKept` reader keeps repeated keys for callers that
need both occurrences. Keys must be scalars. See the
[reader cases](__tests__/tree.test.ts).

A row Spwn wrote itself is [read as JSON](kept.ts), with the same shape and
refusals. One that is not JSON goes through the YAML reader.

The reader follows go-yaml 3.0.5, under [its own license](../../../../docs/_assets/go-yaml-license.txt).

A [document](document.ts) has a `kind` and one shape for that kind.
There is no format number or automatic upgrade. The reader checks the
kind first. It returns no value if it finds any refusals. Each
[refusal](refusal.ts) has a file, line, column, path, rule and explanation,
with room for a suggestion and reference page. The document can supply
its own wording. Report the collected refusals in file order. A syntax
error can stop parsing before field checks.

Use each field's declared key. An old name gets the same refusal as any
other unknown key. A [close spelling](wording.ts) can earn a suggestion.
Correct the file by hand. A declaration with an all-digit object key
throws. A field takes text, a boolean, a listed word, a list, a map or a
nested object. Mark presence, defaults and groups that require exactly
one member. Cross-field rules run only after the object reads successfully.

For a [wire description](described.ts), distinguish unrestricted text
from a [closed list](closed.ts). `variantsOf` reads each tag from the
value's JSON and rejects a missing, empty or repeated tag.

## How is one line of a document changed?

Give [`amend`](amend.ts) the text and one [change](change.ts). Add an item
to a list, drop one or set a value. Set reaches a key of the document or a
key inside one of its maps. You get the new text, or a refusal with a line
and a reason. The document is never printed again, so comments, quotes,
spaces and line ends outside the change stay as written.

The new text goes through the same reader. It is given back only if it
holds the old values with that one change. A document that already says so
comes back as it was. For several items, call it again on each result.

- An added item takes the place after the last one, with its indentation
  and quotes. Comments below the list stay below. One indented deeper than the dash
  belongs to the last item, so the new item goes after it.
- A dropped item takes the comment on its own line with it. A comment above
  it stays. The last item leaves `[]`.
- A missing key is written at the end of the document.

An `invalid` refusal means the document does not read. A `by-hand` refusal
leaves the change to a person. Examples are an item written twice, a comment
between or under the lines of a dropped item or two items on one line. The
[cases](__tests__/amend.test.ts) show each shape.

Decode the file as strict UTF-8 and keep its byte order mark in the text.
A decoder that replaces broken bytes would change lines nobody meant.

## How can an offline editor keep the original document?

Give [`readDraft`](draft.ts) the original text. It uses the same reader as
the engine and returns values a form can represent without rounding large
integers. Give `draftText` that text and the intended fields. It edits the
source in memory, reads the result again and refuses a mismatch. A list
with no items and a missing list have different meanings. See the
[editor cases](__tests__/draft.test.ts).

Use `sameDraft` to compare values when restoring a saved file. Order matters
for lists. Reordering keys in a map preserves its meaning.

The desktop binds these functions in its [document adapter](../../../../apps/desktop/src/composition/documents.ts).
A form receives the port. Reading a draft requires no running engine, file
access or installation. A successful edit proves only what the document says.
The engine still owns resolution and execution.

## What changes with a field?

1. Describe it alongside the other fields of the document. Start with [the typed readers](typed.ts)
   and the [object reader](object.ts).
2. Exercise an accepted value and the relevant failures. The
   [document rules](../../../../specs/architecture/__setup__/rules/documents.ts) check each
   claim against the description.
3. Regenerate [schema coverage](../../../../docs/reference/schema-coverage.md).
   Inspect both pending checks and the [generated forms](../generator/README.md).

The [change report](diff.ts) checks both directions. Can the new reader
read old documents, and the old reader new ones? Check added and removed
variants too. Wording, a noun, key order and role alone do not count as a
shape change.

## What does a proof have to catch?

A case must exercise the property it claims. A positive case must read
whole with the required presence or absence. A negative case must reach
the named rule at that property. The [seeded generator](generate.ts)
does not solve cross-field rules. [Generated checks](mutations.ts) allow
those rules to refuse a sample, require at least one accepted sample,
check its printed form on rereading and test that each mutation fails
under the intended rule at the intended property.

Write cross-field and system cases by hand. A [system case](proof.ts)
must write the property and pass on its own document. It must fail when
all occurrences are removed. For booleans and lists of choices with
another word, it must also fail when the values are swapped. A case
that still passes has not proved the effect.
