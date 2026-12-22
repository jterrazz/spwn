import { background } from '../../../../../kernel/confirmation/context.ts';
import { doctor } from '../../../internal/application/doctor.ts';

const context = background();
const one = {
    repair: 'run `spwn images update macos`',
    says: 'the update of macos was interrupted',
};

async function asked(left?: Parameters<typeof doctor>[2]['left']) {
    const given = {
        left,
        names: async () => await Promise.resolve([]),
        process: { answers: () => true, held: () => true },
    };
    const { findings } = await doctor(context, { path: '' }, given);
    return findings;
}

describe('leftovers', () => {
    test('the doctor says what an engine that died left, each with its way out', async () => {
        // Given - one image left half replaced, and an engine that knows of none
        const said = await asked(async () => await Promise.resolve([one]));
        const none = await asked();

        // Then - it is a finding with its own repair
        expect([said, none]).toStrictEqual([[{ check: 'images', ...one }], []]);
    });

    test('leftovers that cannot be read are a finding, never the silence of a sound Mac', async () => {
        // Given - records that cannot be read
        const [said, ...others] = await asked(
            async () => await Promise.reject(new Error('the records are damaged')),
        );

        // Then - the doctor says so
        expect([said?.check, said?.says.includes('the records are damaged'), others]).toStrictEqual(
            ['images', true, []],
        );
    });
});
