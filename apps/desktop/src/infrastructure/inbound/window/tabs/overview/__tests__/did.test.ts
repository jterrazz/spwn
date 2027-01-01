import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../../../../../../application/fleet/entry.ts';
import { didOf, madeAt } from '../did.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');
const MINUTE = 60_000;

const line = (ago: number, more: Partial<JournalEntry>): JournalEntry => ({
    at: NOW - ago * MINUTE,
    call: 'machines.start',
    duration: 0,
    result: 'done',
    what: 'done',
    where: 'lab',
    who: 'machines.start',
    ...more,
});
const by = (creation: string) => ({ asker: { creation, name: 'dev' } });
const OWN = by('dev@2');

const whats = (entries: readonly JournalEntry[], most = 5, name = 'dev') => {
    const { days, more } = didOf(entries, { id: 'dev', name }, NOW, most);
    const rows = days.flatMap((day) => day.rows);
    return { more, rows: rows.map(({ again, entry }) => [entry.what, again.length]) };
};

describe('did', () => {
    test('only what a machine asked itself is what it did', () => {
        // Given - its own act, one on it, one of a machine whose name starts as its own, and one of nobody named
        const entries = [
            line(1, { ...OWN, what: 'own' }),
            line(2, { what: 'on it', where: 'dev' }),
            line(3, { ...by('dev-two@2'), what: 'other' }),
            line(4, { asker: { name: 'dev' }, what: 'unnamed' }),
        ];

        // Then - its own is alone
        expect(whats(entries)).toStrictEqual({ more: false, rows: [['own', 0]] });
    });

    test('what a deleted machine of the same name did is not its own', () => {
        // Given - an act before this one was made, a creation refused since, and an act after
        const entries = [
            line(9, { ...OWN, what: 'before' }),
            line(8, { where: 'dev', who: 'machines.create' }),
            line(6, { ...OWN, what: 'after' }),
            line(5, { result: 'refused', where: 'dev', who: 'machines.create' }),
        ];

        // Then - the first is left out, and the refused creation cuts nothing
        expect(whats(entries).rows).toStrictEqual([['after', 0]]);
    });

    test('a machine named otherwise than its id takes none of the acts of the one before it', () => {
        // Given - the same id twice, named Dev One: the engine writes that name where one is made and deleted
        const before = line(9, { ...OWN, what: 'before' });
        const gone = line(8, { where: 'Dev One', who: 'machines.delete' });

        // Then - nothing before its making is its own
        expect(whats([before, gone], 5, 'Dev One').rows).toStrictEqual([]);
    });

    test('of two machines that had its id, the creation tells them apart when no line says which was made', () => {
        // Given - an act of each, and no line of a making or a delete kept
        const entries = [
            line(9, { ...OWN, what: 'before' }),
            line(2, { ...by('dev@3'), what: 'after' }),
        ];

        // Then - only the acts of the last are its own
        expect(whats(entries).rows).toStrictEqual([['after', 0]]);
    });

    test('the same refusal again and again is one row, and the rest is left to the Journal', () => {
        // Given - thirty refusals one after the other, then six acts on as many machines
        const refused = Array.from({ length: 30 }, (_, at) =>
            line(at + 1, { ...OWN, result: 'refused', what: 'refused' }),
        );
        const acts = Array.from({ length: 6 }, (_, at) =>
            line(60 + at, { ...OWN, where: `m${String(at)}` }),
        );

        // Then - five rows, the first of thirty
        const { more, rows } = whats([...refused, ...acts]);
        expect([more, rows.length, rows[0]]).toStrictEqual([true, 5, ['refused', 29]]);
    });

    test('a machine was made when the one that made it did, and not when another did', () => {
        // Given - the creation by its maker, one by a machine of that name since, one refused
        const maker = { creation: 'dev@2', id: 'dev', name: 'dev' };
        const made = { where: 'lab', who: 'machines.create' };
        const entries = [
            line(1, { ...OWN, ...made, result: 'refused' }),
            line(2, { ...by('dev@3'), ...made }),
            line(7, { ...OWN, ...made }),
        ];

        // Then - its own line says when, and a line no longer kept says nothing
        const lab = { id: 'lab', maker, name: 'lab' };
        expect(madeAt(entries, lab)).toBe(NOW - 7 * MINUTE);
        expect(madeAt(entries.slice(0, 2), lab)).toBeUndefined();
        expect(madeAt([line(1, made)], { id: 'lab', name: 'lab' })).toBeUndefined();
    });
});
