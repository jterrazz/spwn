/** A refusal as the engine tells it: its sentence, and what it is about when it says. */
export type Refusal = { readonly subject?: string; readonly when: string };

// value: a flag of the command line as the engine's sentence spells it, its name kept.
const FLAG = /(?<![\w-])--(?<name>[a-z][a-z-]*)/gu;

// invariant: a refusal reaches the window as a sentence of the window, never of the command line: a flag the engine's
// invariant: sentence names is said as the value it holds, `--key` as "the key", and no backtick is drawn raw; then what
// invariant: it is about (plan amendment 128 (a)).
export function refusedOf(failure: Refusal): string {
    const why = failure.when.replaceAll(FLAG, 'the $<name>').replaceAll('`', '');
    return failure.subject === undefined ? why : `${why}: ${failure.subject}`;
}
