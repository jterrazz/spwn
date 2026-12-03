# quality

The rule engine a repository is judged by: a rule as a row of a catalogue, its fixtures held to their exact reports, and the page of the catalogue.

A repository writes its own rules over its own tree; the engine knows no tree. This one's rules are in `__legacy__/go/specs/architecture/skeleton/`.

## Read it in five minutes

1. `contract/rule.ts`: a rule (its id, its name, what it protects, its check), a family, and the report of one fixture.
2. `internal/domain/catalogue.ts`: a catalogue held sound, judged on a tree, written as a page; the reports written and read as one text.
3. `internal/domain/debt.ts`: the debts a repository still owes its rules, read from its baseline, and what a rule says once they are held.
4. `composition.ts`: all a repository knows of the engine.
5. `__legacy__/go/primitives/quality/specs/qualitytest/`: the harness a repository's proofs run, which holds every rule to its fixtures and their reports; not ported, since no TypeScript repository proof reads it yet.

## Owns

- The shape of a rule and of a catalogue: an id is the letter of a family and a number, and the rules come family by family.
- The exact report: what a rule says of a fixture is kept whole, line for line, in `<id>.txt`, and rewritten only by the update flag.
- The page of a catalogue: one heading per family, one line per rule.
- The baseline: a debt a rule is still owed is one line, `<rule> <file> <count> <lot> <reason>`, in one file that only shrinks; a line that says more than the file crosses is refused.

## Never

- A rule of its own, or a tree: what a tree holds and what crosses it are the repository's.
- A suppression written beside the code.
