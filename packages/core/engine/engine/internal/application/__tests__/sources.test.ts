import { background } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';

import { openSources } from '../sources.ts';

const context = background();
const encoder = new TextEncoder();

describe('sources', () => {
    // invariant: the real path takes the place of the path v0.2.0 was given, and of that alone: a source removed or
    // opened again while its folder was read is left as it is.
    test('a real path settles the path v0.2.0 was given, and nothing recorded since', async () => {
        // Given - two folders at the paths v0.2.0 was given, as the memory carried them
        const shelf = inProcess();
        const kept = openSources(shelf);
        for (const name of ['fleet', 'tools']) {
            const row = { kind: 'source', name, given: `/short/${name}` };
            await shelf.put(context, 'sources.followed', name, encoder.encode(JSON.stringify(row)));
        }
        const listed = await kept.list(context);

        // When - one is settled, then again from a list that is old, and the other once it is removed
        const settle = async (real: string): Promise<void> => {
            for (const one of listed) {
                if ('path' in one) {
                    await kept.settle(context, one, `${real}/${one.name}`);
                }
            }
        };
        await kept.forget(context, 'tools');
        await settle('/code');
        await settle('/later');
        const after = await kept.list(context);

        // Then - the first real path is the record, and the one removed is not back
        expect(listed).toStrictEqual([
            { given: true, name: 'fleet', path: '/short/fleet' },
            { given: true, name: 'tools', path: '/short/tools' },
        ]);
        expect(after).toStrictEqual([{ name: 'fleet', path: '/code/fleet' }]);
    });
});
