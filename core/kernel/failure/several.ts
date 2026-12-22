import { failed, FailureError } from './failure.ts';

function sentence(failure: FailureError): string {
    const { mode, subject } = failure;
    return [mode.when, subject, failure.said()].filter((said) => said !== '').join(': ');
}

// value: what became of each thing a call was asked for, by the words said of it: `dev built, web not built`. A word
// about nothing is not said.
export function became(...told: readonly (readonly [readonly string[], string])[]): string {
    return told
        .filter(([names]) => names.length > 0)
        .map(([names, word]) => `${names.join(', ')} ${word}`)
        .join(', ');
}

// invariant: a call that tried several things and did not do some of them says each with why, never the first alone. It
// fails by the mode of the first that failed, before one that was only refused, about `subject`: what it did and did not.
export function several(missed: readonly FailureError[], subject: string): FailureError {
    const [first, ...more] = missed;
    if (first === undefined) {
        throw new Error('several: nothing failed');
    }
    const told = missed.find((one) => one.mode.type === failed) ?? first;
    const cause = more.length === 0 ? first : new Error(missed.map(sentence).join('; '));
    return new FailureError(told.mode, subject, cause);
}
