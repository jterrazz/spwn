import { looksSecret } from './titled.ts';

// value: what stands for a hidden value in a sentence and in a command.
export const DOTS = '••••••';

// value: the value of a set nobody should read over a shoulder, none when it is an ordinary one.
export const secretOf = (name: string, value: string): { readonly secret?: string } =>
    value !== '' && looksSecret(name, value) ? { secret: value } : {};

// value: a value as a sentence or a command may write it: as JSON, between the quotes of a shell, or as it is.
const writtenAs = (secret: string): readonly string[] => [
    JSON.stringify(secret).slice(1, -1),
    secret.replaceAll("'", String.raw`'\''`),
    secret.replaceAll(/["$\\`]/gu, String.raw`\$&`),
    secret,
];

// invariant: a sentence says the hidden value nowhere, whoever wrote the sentence and however it escaped the value: the
// invariant: engine's question repeats it. The longest form goes first, so none leaves a piece of itself.
export function veiled(said: string, secret: string): string {
    let now = said;
    for (const form of writtenAs(secret).toSorted((one, other) => other.length - one.length)) {
        now = now.replaceAll(form, DOTS);
    }
    return now;
}
