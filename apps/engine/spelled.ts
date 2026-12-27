import type { Context } from '@spwn/core/kernel/confirmation/context';
import { notFound } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';

import { naming } from './naming.ts';

// value: the words of a call, as its line carried them.
type Words = Readonly<Record<string, unknown>>;

// value: the id of the machine a word names, its id or its name, as the fleet says it now.
export type Identified = (context: Context, word: string) => Promise<string>;

// value: the words an act's keys are named by, from its name and the words of its line, and in `born` the creation of
// each machine they name.
export type Spelled = (context: Context, name: string, words: Words) => Promise<Words>;

// invariant: one machine has one key, its id, whatever word an act names it by. A word no machine answers to is keyed
// as the id it would have, This Mac's own spellings among them; when the fleet cannot be read, the act names no
// machine, so it takes the turn whole rather than a key another act does not share.
export function spelled(names: {
    // value: the creation of the machine a word names, which one made again under its name never shares.
    readonly creation?: Identified | undefined;
    readonly identified?: Identified | undefined;
    readonly idOf: (name: string) => string;
}): Spelled {
    const keyOf = async (context: Context, word: string): Promise<string> => {
        if (names.identified === undefined) {
            return word;
        }
        try {
            return await names.identified(context, word);
        } catch (error) {
            return from(error).mode.type === notFound ? names.idOf(word) : '';
        }
    };
    // value: the creation of the machine a word names, none when no machine answers to it or nothing says so.
    const bornOf = async (context: Context, word: string): Promise<string> => {
        try {
            return (await names.creation?.(context, word)) ?? '';
        } catch {
            return '';
        }
    };
    // invariant: what a line says of `named` or `born` itself is never read: both are what the fleet gave.
    return async (context, name, words) => {
        const read = naming[name]?.(words) ?? [];
        const named = await Promise.all(read.map(async (one) => await keyOf(context, one)));
        const born = await Promise.all(read.map(async (one) => await bornOf(context, one)));
        return { ...words, born, named };
    };
}
