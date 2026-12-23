import { looksSecret } from './titled.ts';

// value: what stands for a hidden value in a sentence and in a command.
export const DOTS = '••••••';

// value: the value of a set nobody should read over a shoulder, none when it is an ordinary one.
export const secretOf = (name: string, value: string): { readonly secret?: string } =>
    value !== '' && looksSecret(name, value) ? { secret: value } : {};

// invariant: a sentence says the hidden value nowhere, whoever wrote the sentence: the engine's question repeats it.
export const veiled = (said: string, secret: string): string => said.replaceAll(secret, DOTS);
