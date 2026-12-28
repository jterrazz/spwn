import { background } from '../../../../../kernel/confirmation/context.ts';
import { memories } from '../../../__tests__/engine/memories.ts';
import { opened } from '../../../__tests__/engine/opened.ts';
import type { Run } from '../../../__tests__/engine/opened.ts';
import { over } from '../../../composition.ts';
import type { Reach } from '../../../composition.ts';

const context = background();
const encoder = new TextEncoder();

// value: the engine over an empty space, its vault's book and the mark of a removal both kept as words that no longer
// read.
async function damaged(): Promise<Run> {
    const holder: { reach?: Reach } = {};
    const core = over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: (handed) => {
                holder.reach = handed;
                return { ...memories().fleet, names: async () => await Promise.resolve([]) };
            },
        },
    );
    const { run } = await opened(core);
    for (const key of ['book', 'removing.token']) {
        await holder.reach?.shelf.put(context, 'vault.book', key, encoder.encode('{"kind":7}'));
    }
    return run;
}

const reset = ['memory', 'reset', '--confirm', 'reset', '--record'];

describe('alone', () => {
    test('the mark of a removal that cannot be read is never set aside', async () => {
        // Given - a book and a mark that cannot be read
        const run = await damaged();

        // When - the mark is asked out of the way
        const refused = await run(...reset, 'vault.book/removing.token');
        const left = await run('memory', 'dump', '--store', 'vault.book');

        // Then - it is refused, and still there
        expect(refused[2]).toContain('memory.no-record: vault.book/removing.token');
        expect(left[1]).toContain('"key":"removing.token"');
    });

    test('the book is set aside as it was, and the mark beside it is untouched', async () => {
        // Given - the same memory
        const run = await damaged();

        // When - the book alone is asked out of the way
        const done = await run(...reset, 'vault.book/book');
        const left = await run('memory', 'dump', '--store', 'vault.book');
        const aside = await run('memory', 'dump', '--store', 'memory.aside');

        // Then - it is kept whole in the store of what is set aside, and the mark stays
        expect(done).toStrictEqual([0, '{"emptied":["vault.book/book"]}', '']);
        expect([left[1].includes('"book"'), left[1].includes('removing.token')]).toStrictEqual([
            false,
            true,
        ]);
        expect(aside[1]).toContain('"key":"vault.book/book"');
        expect(aside[1]).toContain(String.raw`{\"kind\":7}`);
    });
});
