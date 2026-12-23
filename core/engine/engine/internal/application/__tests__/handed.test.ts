import { background } from '../../../../../kernel/confirmation/context.ts';
import { rooming } from '../../../../vault/internal/domain/placing.ts';
import { guestsOf } from '../handed.ts';

const context = background();

describe('handed', () => {
    test('a space that says nothing of a machine proves none, and runs nothing in one, as root or not', async () => {
        // Given - a space with no reader of a proof, no run and no step of root
        const guests = guestsOf({});

        // When - each is asked
        const proved = await guests.proved(context, 'lab');
        const ran = await Promise.allSettled([
            guests.run(context, 'lab', ['true']),
            guests.rooted(context, 'lab', rooming),
        ]);

        // Then - none is proved, and both are refused
        expect([proved, ran.map((one) => one.status)]).toStrictEqual([
            false,
            ['rejected', 'rejected'],
        ]);
    });
});
