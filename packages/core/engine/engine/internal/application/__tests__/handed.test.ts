import { background } from '../../../../../kernel/confirmation/context.ts';
import { guestsOf } from '../handed.ts';

const context = background();

describe('handed', () => {
    test('the machinery that says nothing of a machine proves none, and runs nothing in one, as root or not', async () => {
        // Given - the machinery with no reader of a proof, no run and no step of root
        const guests = guestsOf({});

        // When - each is asked
        const proved = await guests.proved(context, 'lab');
        const ran = await Promise.allSettled([
            guests.run(context, 'lab', ['true']),
            guests.rooted(context, 'lab', { command: { program: 'true' }, does: 'nothing' }),
        ]);

        // Then - none is proved, and both are refused
        expect([proved, ran.map((one) => one.status)]).toStrictEqual([
            false,
            ['rejected', 'rejected'],
        ]);
    });
});
