import { activity } from '@spwn/extensions/activity';
import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import { kept } from '../__setup__/kept.ts';
import { released } from '../__setup__/machines.ts';
import { welcoming } from '../__setup__/steps.ts';

const guests = [
    { name: 'dev', running: true },
    { name: 'ops', running: true },
    { name: 'web', running: true },
];

afterEach(settled);

describe('beaten', () => {
    afterEach(released);

    test('a beat lists the machines once, however many guests run and however many jobs it gives them', async () => {
        // Given - the composed core over one running guest, then over three, each beaten by two extensions
        const lists: number[] = [];
        for (const laid of [guests.slice(0, 1), guests]) {
            const { on, tick } = await kept(100, {
                extensions: [activity(), example()],
                guests: welcoming,
                laid,
            });
            await tick();
            await tick();

            // When - one more beat passes
            const before = on.asked.length;
            await tick();
            lists.push(on.asked.slice(before).filter(([verb]) => verb === 'list').length);
        }

        // Then - it asked the hypervisor for the list once, with one guest as with three
        expect(lists).toStrictEqual([1, 1]);
    });
});
