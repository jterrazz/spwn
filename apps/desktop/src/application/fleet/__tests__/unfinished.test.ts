import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../model.ts';
import { isUnfinished } from '../unfinished.ts';

const lab = { id: 'lab-2', name: 'Lab' };

const ran = (result: string, at: number, more: Partial<JournalEntry> = {}): JournalEntry => ({
    at,
    call: 'machinefile.apply',
    duration: 0,
    part: 'whole',
    result,
    what: result,
    where: 'lab-2',
    who: 'machinefile.apply',
    ...more,
});
const made = (result: string, at: number): JournalEntry => ({
    at,
    call: 'machines.create',
    duration: 0,
    result,
    what: result,
    where: 'Lab',
    who: 'machines.create',
});

describe('unfinished', () => {
    test.each<[string, readonly JournalEntry[], boolean]>([
        ['nothing kept', [], false],
        ['one failed', [ran('failed', 1)], true],
        ['one failed, asked by its name', [ran('failed', 1, { where: 'Lab' })], true],
        ['one failed, then one done', [ran('done', 3), ran('failed', 1)], false],
        ['one done, then one failed', [ran('done', 1), ran('failed', 3)], true],
        ['one failed, then one refused', [ran('failed', 1), ran('refused', 3)], true],
        ['one refused', [ran('refused', 1)], false],
        ['a part that failed', [ran('done', 1), ran('failed', 3, { part: 'ruff' })], false],
        ['a part done since', [ran('failed', 1), ran('done', 3, { part: 'ruff' })], true],
        ['the machine made again', [ran('failed', 1), made('done', 3)], false],
        ['a creation that failed since', [ran('failed', 1), made('failed', 3)], true],
        ['another machine', [ran('failed', 1, { where: 'other' })], false],
    ])('%s says whether a setup is left', (_, lines, isLeft) => {
        // Given - what the Journal holds
        const kept = lines;

        // Then - a setup is left only when the last whole one failed
        expect(isUnfinished(kept, lab)).toBe(isLeft);
    });
});
