export type { Family, Report, Rule } from './contract/rule.ts';
export type { Debts } from './internal/domain/debt.ts';

// invariant: all a repository knows of the engine: a catalogue of its own rules, held sound, judged on its tree, and
// written as a page; the reports of a rule's fixtures, written and read as one text; the debts a repository still
// owes its rules, read from its baseline.
export { judge, page, read, sound, written } from './internal/domain/catalogue.ts';
export { owed } from './internal/domain/debt.ts';
