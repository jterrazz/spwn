/** A refusal as the engine tells it: its code, its sentence, and what it is about when it says. */
export type Refusal = { readonly code?: string; readonly subject?: string; readonly when: string };

/** A refusal as the window says it: its sentence, and the field of the sheet it is about, by its input, when one. */
export type Said = { readonly field?: string; readonly why: string };

// value: a flag of the command line as the engine's sentence spells it, its name kept.
const FLAG = /(?<![\w-])--(?<name>[a-z][a-z-]*)/gu;

// value: the refusals of pairing a Mac the window says in a sentence of its own, written for a person who typed a
// value: name and pasted a key, never a word of the code nor the name after a colon (plan amendment 135, N5).
const WORDED: ReadonlyMap<string, string> = new Map([
    [
        'device.bad-key',
        'This is not a device key. Paste the line spwn-next devices key prints on that Mac',
    ],
    [
        'device.no-key',
        'This build of Spwn Next holds no device key for this Mac, so it pairs nothing',
    ],
    [
        'device.own-key',
        "This is this Mac's own device key. Paste the one spwn-next devices key prints on the other Mac",
    ],
    [
        'device.rolled-back',
        'What this Mac trusts was put back to an older copy, so nothing of it is trusted and nothing was paired',
    ],
    [
        'device.unchecked',
        "Spwn Next could not read this Mac's login keychain, so nothing was paired",
    ],
]);

// value: the field of a sheet a refusal is about, by the input it fills (plan amendment 135, N6).
const FIELDS: ReadonlyMap<string, string> = new Map([
    ['device.bad-key', 'key'],
    ['device.bad-name', 'name'],
    ['device.own-key', 'key'],
]);

// invariant: a refusal is said in the window's words: one the window words itself in its own sentence alone;
// invariant: any other with a flag as the value it holds, `--key` as "the key", no backtick drawn raw, then what it
// invariant: is about (plan amendment 128 (a)). The field it names is given beside it.
export function refusedOf(failure: Refusal): Said {
    const field = failure.code === undefined ? undefined : FIELDS.get(failure.code);
    const worded = failure.code === undefined ? undefined : WORDED.get(failure.code);
    const said = failure.when.replaceAll(FLAG, 'the $<name>').replaceAll('`', '');
    const why = worded ?? (failure.subject === undefined ? said : `${said}: ${failure.subject}`);
    return field === undefined ? { why } : { field, why };
}
