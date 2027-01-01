import { machineOf } from '../../../extension/__tests__/support/machine.ts';
import { unknown } from '../../../kernel/call/call.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../kernel/record/process.ts';
import { compose } from '../composition.ts';

const creation = 'dev@20261130T000000Z';
const undated = 'mark/1/2/3/4';
const dated = `${undated}/5`;

// value: how many steps give dev a scope, and what is said with none, by the identity kept of it and the live one.
async function planned(kept: string, live: string) {
    const {
        keys: [spwn],
    } = compose({
        absent: unknown,
        builds: {
            open: async () =>
                await Promise.resolve({ identity: async () => await Promise.resolve(live) }),
        },
        find: async () =>
            await Promise.resolve({ by: '', creation, disk: kept, id: 'dev', name: 'dev' }),
        now: () => new Date('2026-11-30T00:00:00Z'),
        shelf: inProcess(),
    });
    const wanted = JSON.stringify({ scopes: ['machines:manage'] });
    const plan = await spwn?.prepare?.(background(), machineOf(), wanted, []);
    return [plan?.steps.length, plan?.notices?.join('')];
}

describe('composition', () => {
    test.each([
        ['kept with its instant', dated],
        ['kept by an earlier version', undated],
    ])('a disk that says when it was made is given a scope: %s', async (_, kept) => {
        // Given - a disk under the same numbers, with its instant
        const plan = await planned(kept, dated);

        // Then - one step gives it, and nothing is refused
        expect(plan).toStrictEqual([1, undefined]);
    });

    test('a file system that keeps no creation instant gives no scope', async () => {
        // Given - a disk under the same numbers, and no instant on either side
        const plan = await planned(undated, undated);

        // Then - the numbers are no proof, and the plan says so
        expect(plan).toStrictEqual([
            0,
            'no scope is given to dev: Spwn cannot tell that its disk is the one it made',
        ]);
    });
});
