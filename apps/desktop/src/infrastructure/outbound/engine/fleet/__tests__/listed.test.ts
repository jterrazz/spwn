import { describe, expect, test } from 'vitest';

import { fleetOf } from '../listed.ts';

const lab = { id: 'lab', name: 'lab', state: 'running' };
const maker = { creation: 'dev@1', id: 'dev', name: 'dev' };
const makerOf = (told: unknown) => fleetOf({ machines: [{ ...lab, maker: told }] })?.[0]?.maker;

describe('listed', () => {
    test('a machine keeps who made it, and only a plain yes says that one is deleted', () => {
        // Given - a maker there, one deleted, and one said deleted in a word nobody knows
        const read = [maker, { ...maker, gone: true }, { ...maker, gone: 'yes' }].map(makerOf);

        // Then - the second alone is gone
        expect(read).toStrictEqual([maker, { ...maker, gone: true }, maker]);
    });

    test.each([
        ['a word', 'dev'],
        ['nothing', null],
        ['no id', { creation: 'dev@1', name: 'dev' }],
    ])('a maker that is %s leaves its machine in the list', (_, told) => {
        // Given - a list whose machine has such a maker
        const list = fleetOf({ machines: [{ ...lab, maker: told }, lab] });

        // Then - both machines are there, as if nobody made them
        expect(list).toStrictEqual([lab, lab]);
    });
});
