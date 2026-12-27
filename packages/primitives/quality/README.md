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
Give each family a unique uppercase letter and a nonempty name. A rule
needs a unique name, what it protects and an ID made of the family letter,
a dash and two digits. Keep IDs unique and in increasing numeric
order within each family. Follow the declared family order.
The catalogue page gives each nonempty family a heading and each
rule a line with its fixture count.

The [report format](internal/domain/catalogue.ts) preserves the
diagnostic lines for each example in order. The repository supplies
the fixture harness and decides where expected output lives.
Change that output deliberately when the rule's message changes.

### When must a baseline change?

Use `<rule> <file> <count> <lot> <reason>`. Give a positive count
and a lot such as `S1-02`. Duplicating a rule and file is refused.
Keep the baseline shrinking. A line claiming more findings than
remain in the file is itself an error.
The count is exact per file and rule. New findings above it surface the whole
group. When the count falls, lower the entry or delete it at zero. The baseline
checks counts and cannot tell whether one finding replaced another.

See [catalogue tests](internal/domain/__tests__/catalogue.test.ts) and
[baseline tests](internal/domain/__tests__/debt.test.ts) before changing the format.
[Architecture](../../../specs/architecture/README.md) owns the rules of this repository.
