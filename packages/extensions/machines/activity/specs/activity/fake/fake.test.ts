import { newMachine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import { fake } from '../../../__tests__/activity/fake.adapter.ts';
import { atRest, readEach, readings, silence } from '../../../__tests__/activity/meter.ts';
import type { Open } from '../../../__tests__/activity/meter.ts';
import type { Reading } from '../../../internal/domain/reading.ts';

const probe = { name: 'probe', summary: 'a probe' } as const;

const open: Open = (reading, silent) => {
    const held = new Map<string, Reading>();
    if (!silent) {
        held.set('dev', reading);
    }
    return { machine: newMachine('dev', probe), meter: fake(held) };
};

describe('fake', () => {
    afterEach(settled);

    test('testTheFakeMeasuresAMachine: a machine at work is read whole: its system, how busy it is, its memory, its disk, what it wrote and received', async () => {
        // Given - the readings every adapter is held to
        const want = readings;

        // When - each is read through the fake
        const got = await readEach(open);

        // Then - each is read whole
        expect(got).toStrictEqual(want);
    });

    test('testTheFakeMeasuresAMachine: a machine that says nothing is an error that says why, never a zero', async () => {
        // Given - a fake that holds nothing of the machine
        const said = atRest;

        // When - the machine is read
        const why = await silence(open);

        // Then - it fails with a reason
        expect([said.system, why]).toStrictEqual(['linux', 'the machine says nothing of its work']);
    });
});
