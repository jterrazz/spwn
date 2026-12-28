import { settled } from '@spwn/test/double';

import { steppingOn } from '../../../../../kernel/call/stepping.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing } from '../../../__tests__/plugin/asked.ts';
import { bench } from '../../../__tests__/plugin/bench.ts';

describe('lent', () => {
    afterEach(settled);

    // invariant: every step an install runs as root inside a guest runs inside one loan of the turn, so an install of
    // another guest goes on beside it; on This Mac it lends nothing.
    test.each([
        ['a guest', true],
        ['This Mac', false],
    ])('an install on %s lends the turn for its admin steps as it must', async (_where, guest) => {
        // Given - a machine whose installs lend, and what root ran inside each loan
        const { dev, root } = bench();
        if (guest) {
            dev.hosted();
        }
        const loans: number[] = [];
        dev.commandContext = steppingOn(background(), async (part) => {
            const before = root.ran.length;
            const ran = await part();
            loans.push(root.ran.length - before);
            return ran;
        });

        // When - a plugin of apt is installed
        const [exit] = await dev.command(...installing('tool'));

        // Then - each command of root on a guest ran alone in a loan, and none of This Mac's did
        expect([exit, root.ran.length > 0]).toStrictEqual([0, true]);
        expect(loans.filter((ran) => ran > 0)).toStrictEqual(guest ? root.ran.map(() => 1) : []);
    });
});
