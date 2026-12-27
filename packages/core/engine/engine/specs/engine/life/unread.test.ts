import { background } from '../../../../../kernel/confirmation/context.ts';
import { doctor } from '../../../internal/application/doctor.ts';

const context = background();

type Damaged = NonNullable<Parameters<typeof doctor>[2]['damaged']>;

async function told(damaged?: Damaged) {
    const given = {
        damaged,
        names: async () => await Promise.resolve([]),
        process: { answers: () => true, held: () => true },
    };
    const { findings } = await doctor(context, { path: '' }, given);
    return findings;
}

describe('unread', () => {
    test('the doctor names each record that cannot be read, what still works and the way out of each', async () => {
        // Given - a memory with a record of each way out, and one that reads whole
        const says = await told(
            async () =>
                await Promise.resolve([
                    { record: "plugins.installs/it's one", way: 'aside' },
                    { record: 'example.greetings/dev', way: 'refilled' },
                    { instead: '`finish it`', record: 'vault.book/removing.a', way: 'instead' },
                    { record: 'machine.machines/dev', way: 'none' },
                ]),
        );
        const sound = await told();

        // Then - one finding a record, in its words, with a command a shell reads as it is written
        expect(sound).toStrictEqual([]);
        const [aside] = says;
        expect([aside?.check, aside?.says]).toStrictEqual([
            'records',
            "one record of the memory cannot be read: plugins.installs/it's one. Only what needs that record is refused, and every other record is read as before",
        ]);
        const repairs: readonly unknown[] = says.map((one) => one.repair);
        expect(repairs).toStrictEqual([
            expect.stringContaining(
                String.raw`memory reset --record 'plugins.installs/it'\''s one' --plan`,
            ),
            expect.stringContaining('memory reset --confirm reset'),
            'run `finish it`',
            expect.stringContaining('memory dump --store machine.machines'),
        ]);
    });

    test('a memory that cannot be listed is a finding, never the silence of a sound one', async () => {
        // Given - a memory that answers no list
        const said = await told(async () => await Promise.reject(new Error('the disk is gone')));

        // Then - its cause is said
        expect(said.map((one) => one.says)).toStrictEqual([
            'the records of the memory could not be read: the disk is gone',
        ]);
    });
});
