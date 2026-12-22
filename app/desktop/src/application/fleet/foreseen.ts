// value: one plugin a job installs, every pack opened: the versions it asks for, whether a step of it runs as
// value: administrator inside the new computer, and the addresses its steps name.
export type Brought = {
    readonly name: string;
    readonly versions: readonly string[];
    readonly admin: boolean;
    readonly fetches: readonly string[];
};

// value: one step as the engine writes it, word for word.
export type Written = { readonly does: string; readonly run: string; readonly root: boolean };

// value: one thing only the computer can say, by the engine's kind of it.
export type Unknown = { readonly kind: string; readonly says: string };

// value: everything a job does on a computer that does not exist yet, under the digest that names it all.
// invariant: `unknown` is what the owner agrees not to know. `aheadOf` says it and `coverable` is the engine's own
// invariant: word on whether one press may be offered, and nothing here reads a sentence to decide it.
export type Foreseen = {
    readonly digest: string;
    readonly plugins: readonly Brought[];
    readonly steps: readonly Written[];
    readonly notices: readonly string[];
    readonly unknown: readonly Unknown[];
    readonly coverable: boolean;
};

const FETCHED =
    /^run the install script of [^\s,]+,? (?:fetched )?from (?<address>https:\/\/[^\s,]+)/u;
const ADDRESS = /(?<address>https:\/\/[^\s,]+)/u;
const FOLDED = new Set(['chosen', 'held', 'script', 'target']);

function scriptFrom(text: string, written: RegExp): string {
    const address = written.exec(text)?.groups?.address;
    return address !== undefined && URL.canParse(address)
        ? `Runs a script from ${new URL(address).host}.`
        : 'Runs a script that can be read only once the computer exists.';
}

// invariant: a script from an address is always said, by its address. A kind this window does not know is said whole.
export function aheadOf({ notices, steps, unknown }: Foreseen): readonly string[] {
    const scripts = [
        ...steps
            .filter(({ does }) => FETCHED.test(does))
            .map(({ does }) => scriptFrom(does, FETCHED)),
        ...unknown
            .filter(({ kind }) => kind === 'script')
            .map(({ says }) => scriptFrom(says, ADDRESS)),
    ];
    return [
        ...new Set([
            ...scripts,
            ...(unknown.some(({ kind }) => kind === 'chosen')
                ? ['Some versions are chosen when it installs.']
                : []),
            ...unknown.filter(({ kind }) => !FOLDED.has(kind)).map(({ says }) => says),
            ...notices,
        ]),
    ];
}

// value: the rest of what nobody can know yet, in the engine's words, for whoever opens the details.
export const foldedOf = ({ unknown }: Foreseen): readonly string[] =>
    unknown.filter(({ kind }) => FOLDED.has(kind)).map(({ says }) => says);

// invariant: a word presses once. It is made for one creation and kept no longer than its setup.
export function pressWord(): string {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
