import { background } from '../../../../../kernel/confirmation/context.ts';
import { doctor } from '../../../internal/application/doctor.ts';

type Closed = NonNullable<Parameters<typeof doctor>[2]['closed']>;

async function told(closed: Closed) {
    const { findings } = await doctor(
        background(),
        { path: '' },
        {
            closed,
            names: async () => await Promise.resolve([]),
            process: { answers: () => true, held: () => true },
        },
    );
    return findings;
}

describe('closed', () => {
    test('the doctor says why no paired device is let in, and nothing of a book that lets them in', async () => {
        // Given - a book that changed outside Spwn, and one that stands
        const why = { repair: 'pair again', says: 'no paired device is let in' };

        const closed = await told(async () => await Promise.resolve(why));
        const open = await told(async () => {
            await Promise.resolve();
        });

        // Then - the first is one finding, with its way out
        expect([closed, open]).toStrictEqual([[{ check: 'devices', ...why }], []]);
    });

    test('a book that cannot be read is a finding, never the silence of a sound one', async () => {
        // Given - a book whose read fails
        const said = await told(async () => await Promise.reject(new Error('the disk is gone')));

        // Then - its cause is said
        expect(said.map((one) => one.says)).toStrictEqual([
            'the list of paired devices could not be read: the disk is gone',
        ]);
    });
});
