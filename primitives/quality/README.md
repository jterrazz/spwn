# quality

The rule engine a repository is judged by: a rule as a row of a catalogue, its fixtures held to their exact reports, and the page of the catalogue.

## Owns

- The [rule contract](contract/rule.ts) and [catalogue](internal/domain/catalogue.ts)
  that groups rules into named families.
- Reading a [baseline](internal/domain/debt.ts) by rule, file and count.

## Never

- Defines Spwn's product boundaries or discovers the files of a repository.
- Adds exceptions inside the product code it judges.

## How does a repository use it?

Supply a tree and a catalogue through [the public API](composition.ts).
The catalogue checks family letters and rule ids before judging a tree.
A baseline entry also names the work that owes the reduction and why it remains.
The count is exact per file and rule. New findings above it surface the whole
group. When the count falls, lower the entry or delete it at zero. The baseline
checks counts and cannot tell whether one finding replaced another.

See [catalogue tests](internal/domain/__tests__/catalogue.test.ts) and
[baseline tests](internal/domain/__tests__/debt.test.ts) before changing the format.
[Architecture](../../specs/architecture/README.md) owns the rules of this repository.
