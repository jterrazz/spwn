import { from } from '@spwn/core/kernel/failure/mode';

import { badSince, days, done, failedThen, keeps, refusedThen } from '../../contract/journal.ts';
import type { Line } from '../../contract/journal.ts';

const minute = 60_000;

// value: the key a line is kept under: fixed in width so that keys sort as time does, then its rank at that instant.
export function keyOf(at: Date, rank: number): string {
    return `${at.toISOString().replace('Z', '000000Z')}/${String(rank % 1_000_000).padStart(6, '0')}`;
}

// value: a time as the line writes it: its fraction is left out when zero and never ends on a zero.
export function stamped(at: Date): string {
    const [whole = '', fraction = ''] = at.toISOString().slice(0, -1).split('.');
    const held = fraction.replace(/0+$/u, '');
    return held === '' ? `${whole}Z` : `${whole}.${held}Z`;
}

// invariant: a line is made of the call's declared name and the code of what refused it, and of nothing the call was
// handed: neither its input nor the sentence of its failure, which may quote it. An act that waits for the word is
// no act yet and keeps no line.
export function lineOf(at: Date, name: string, ended: unknown): Line | undefined {
    if (ended === undefined) {
        return { at: stamped(at), call: name, outcome: done };
    }
    const { mode } = from(ended);
    if (mode.type === 'needs-confirmation') {
        return undefined;
    }
    const outcome = mode.type === 'refused' || mode.type === 'not-found' ? refusedThen : failedThen;
    return { at: stamped(at), call: name, outcome, failure: mode.code };
}

const since = /^(?<count>[1-9][0-9]{0,5})(?<word>[mhd])$/u;

const unit = { d: 24 * 60 * minute, h: 60 * minute, m: minute } as const;

// value: the oldest instant a read reaches, for how far back it was asked; the epoch when it was not asked.
export function oldest(now: Date, asked: string): Date {
    if (asked === '') {
        return new Date(0);
    }
    const { count, word } = since.exec(asked)?.groups ?? {};
    if (count === undefined || (word !== 'm' && word !== 'h' && word !== 'd')) {
        throw badSince.of(asked);
    }
    return new Date(now.getTime() - Number(count) * unit[word]);
}

// invariant: the journal never holds more than `keeps` lines nor one older than `days`: of the keys it holds, the
// oldest first, this answers the ones to forget.
export function forgotten(now: Date, keys: readonly string[]): readonly string[] {
    const horizon = keyOf(new Date(now.getTime() - days * unit.d), 0).slice(0, -7);
    return keys.filter((key, at) => keys.length - at > keeps || key < horizon);
}
