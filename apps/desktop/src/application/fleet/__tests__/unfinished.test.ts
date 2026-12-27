import { describe, expect, test } from 'vitest';

import type { Operation } from '../model.ts';
import { UNSERVED } from '../read.ts';
import { isUnfinished } from '../unfinished.ts';

const lab = { id: 'lab-2', name: 'Lab' };

const ran = (state: string, started: number, more: Partial<Operation> = {}): Operation => ({
    asked: { inputs: { machine: 'lab-2' }, name: 'machinefile.apply' },
    cancellable: false,
    ended: started + 1,
    id: `${state}-${String(started)}`,
    label: 'Installing',
    part: 'whole',
    spawn: false,
    started,
    state,
    step: 0,
    stepStarted: UNSERVED,
    steps: [],
    target: 'lab-2',
    ...more,
});

describe('unfinished', () => {
    test.each<[string, readonly Operation[], boolean]>([
        ['nothing told', [], false],
        ['one interrupted', [ran('interrupted', 1)], true],
        ['one cancelled, asked by its name', [ran('cancelled', 1, { target: 'Lab' })], true],
        ['one failed, then one done', [ran('done', 3), ran('failed', 1)], false],
        ['one done, then one failed', [ran('done', 1), ran('failed', 3)], true],
        ['one that runs again', [ran('failed', 1), ran('running', 3)], false],
        ['a part that failed', [ran('done', 1), ran('failed', 3, { part: 'ruff' })], false],
        ['a part done since', [ran('failed', 1), ran('done', 3, { part: 'ruff' })], true],
        ['the machine made again', [ran('failed', 1), ran('done', 3, { spawn: true })], false],
        ['another machine', [ran('failed', 1, { target: 'other' })], false],
    ])('%s says whether a setup is left', (_, operations, isLeft) => {
        // Given - what the engine tells of its operations
        const told = operations;

        // Then - a setup is left only when the last whole one was cut
        expect(isUnfinished(told, lab)).toBe(isLeft);
    });
});
