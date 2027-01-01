import { callingAs } from '../../../../../../kernel/call/caller.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { askedBy, itsOwn } from '../made.ts';
import type { Record } from '../record.ts';

const made = '2026-11-30T00:00:00Z';
const dev = { creation: 'dev@20261130T000000Z', id: 'dev' };
const asking = callingAs(background(), dev);

// value: a memory that holds that one record, whatever id is asked.
function holding(said: Partial<Record>) {
    const record = { id: 'dev', image: 'base', made, name: 'dev', system: 'linux', ...said };
    return { get: async () => await Promise.resolve([record, true] as const) };
}

describe('made', () => {
    test('a make is written with the creation that asks and the name it has then', async () => {
        // Given - dev, which its owner calls desk now
        const book = holding({ name: 'desk' });

        // When - dev makes a machine
        const by = await askedBy(asking, book);

        // Then - its record says both
        expect(by).toStrictEqual({ by: dev.creation, by_name: 'desk' });
    });

    test('a make of a machine deleted since is refused, even once another has its name', async () => {
        // Given - another dev, made a day after
        const book = holding({ made: '2026-12-01T00:00:00Z' });

        // When - the first makes a machine
        const late = askedBy(asking, book);

        // Then - nothing is written
        await expect(late).rejects.toThrow('dev');
    });

    test.each([
        ['another machine', 'web@20261130T000000Z'],
        ['its owner', undefined],
    ])('a machine %s made under the id of the one that goes is not deleted', async (_who, by) => {
        // Given - lab, made again since dev was judged
        const lab = { id: 'lab', name: 'lab' };
        const book = holding({ ...lab, ...(by === undefined ? {} : { by }) });

        // When - dev deletes it
        const late = itsOwn(asking, book, lab);

        // Then - it is left, and said changed
        await expect(late).rejects.toThrow('lab');
    });
});
