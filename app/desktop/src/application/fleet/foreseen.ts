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

// value: everything a job does on a computer that does not exist yet, under the digest that names it all.
// invariant: `unknown` is what the owner agrees not to know, so it is always shown.
export type Foreseen = {
    readonly digest: string;
    readonly plugins: readonly Brought[];
    readonly steps: readonly Written[];
    readonly notices: readonly string[];
    readonly unknown: readonly string[];
    readonly blocks: boolean;
};

// invariant: a row that names a key, or a script an address serves, is a plan nobody could read. No press covers it.
export const blocks = ({ key, says }: { readonly key: string; readonly says: string }): boolean =>
    key !== '' || says.startsWith('the script ') || says.startsWith('what the command ');

// invariant: a word presses once. It is made for one creation and kept no longer than its setup.
export function pressWord(): string {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
