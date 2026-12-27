import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Word } from '../../../facts/contract/lasting.ts';
import { found, unread } from '../domain/rank.ts';
import type { Draft } from '../domain/rank.ts';
import { UnsettledError } from './judging.ts';
import type { Judged } from './judging.ts';

// value: the needs one read of a machine raises, and when what they stand on was read; no date of its own for one that
// could not be, which says itself since when.
export type Read = { readonly at: number; readonly drafts: readonly Draft[] };

// invariant: a read that has no word fit to say is itself a need, whether it failed now or was never read. One of a
// machine that is being started or stopped is none: it was not read yet, which is no doubt.
export async function drafted<T>(
    machine: string,
    check: string,
    given: {
        readonly drawn: (said: T) => readonly Draft[];
        readonly word: () => Promise<Word<T>>;
    },
): Promise<Read> {
    const none = Number.POSITIVE_INFINITY;
    const failed = (why: unknown, since?: Date): Read => ({
        at: none,
        drafts: why instanceof UnsettledError ? [] : [unread(machine, check, why, since)],
    });
    try {
        const word = await given.word();
        if ('failure' in word) {
            const since = word.since === undefined ? undefined : new Date(word.since);
            return failed(word.failure, since);
        }
        return { at: word.at, drafts: given.drawn(word.said) };
    } catch (error) {
        return failed(error);
    }
}

export async function checked(context: Context, machine: string, check: Judged): Promise<Read> {
    return await drafted(machine, check.name, {
        drawn: (all) => all.map(({ repair, says }) => found(machine, check.name, says, repair)),
        word: async () => await check.read(context, machine),
    });
}
