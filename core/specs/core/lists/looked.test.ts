import { settled } from '@spwn/test/double';

import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

// value: how many times the words given had the hypervisor list its machines, and how they ended.
async function looks(on: Fleet, ...words: readonly string[]): Promise<readonly number[]> {
    const before = on.asked.length;
    const [exit] = await on.run(...words);
    return [exit, on.asked.slice(before).filter(([verb]) => verb === 'list').length];
}

afterEach(settled);

describe('looked', () => {
    afterEach(released);

    test('a call that changes nothing lists the machines once, however many parts it asks, and an act looks again', async () => {
        // Given - the composed core over dev, running, and lab, stopped
        const on = await fleet(devAndLab);

        // When - dev is read by the calls a person waits for, the start of lab is planned, then lab is deleted
        const shown = await looks(on, 'overview', 'read', '--on', 'dev');
        const needs = await looks(on, 'needs', 'list', '--all');
        const listed = await looks(on, 'machines', 'list');
        const planned = await looks(on, 'machines', 'start', 'lab', '--plan');
        const gone = await on.run('machines', 'delete', 'lab', '--confirm', 'lab');
        const after = await on.run('machines', 'list');

        // Then - each looked once, and the list after the act no longer holds lab
        expect([shown, needs, listed, planned]).toStrictEqual([
            [0, 1],
            [0, 1],
            [0, 1],
            [0, 1],
        ]);
        expect([gone[0], after]).toStrictEqual([
            0,
            [0, '{"machines":[{"id":"dev","name":"dev","state":"running"}]}', ''],
        ]);
    });
});
