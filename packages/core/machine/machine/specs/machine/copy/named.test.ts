import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { cleaned, copying, text } from '../../../__tests__/machine/copying.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { Copier } from '../../../internal/application/copy.ts';
import { Machines } from '../../../internal/application/machines.ts';
import { Marks, unkept } from '../../../internal/application/marks.ts';
import { unshared } from '../../../internal/domain/machine.ts';

const context = background();

// value: a copier over machines whose names are not their ids, and the home of the one named `Dev Linux`.
async function renamed() {
    const { files, guests, homes, mac } = await copying();
    const host = new Host(
        { id: 'build', name: 'Dev Linux', state: 'running' },
        { id: 'lab', name: 'web:8080', state: 'running' },
        { id: 'raw', name: 'Web/Lab', state: 'running' },
    );
    return {
        copier: new Copier({
            guests,
            home: async () => await Promise.resolve({ files, path: mac }),
            machines: new Machines({ host, pages: [], unshared }),
            marks: new Marks(unkept()),
            project: `${mac}/Documents`,
        }),
        landed: join(homes.get('build') ?? '', 'report.pdf'),
        source: `${mac}/Documents/report.pdf`,
    };
}

afterAll(cleaned);

describe('named', () => {
    test('a copy takes a machine by its name as by its id, its case aside', async () => {
        // Given - a machine named otherwise than its id
        const { copier, landed, source } = await renamed();

        // When - a file goes to it by its name
        await copier.copy(context, { destination: 'dev linux:.', overwrite: '', source });

        // Then - it is in the home of that machine
        expect(text(landed)).toBe(text(source));
    });

    test.each([
        ['a colon', 'web:8080:.', 'lab'],
        ['a slash', 'web/lab:.', 'raw'],
    ])(
        'a name that holds %s is refused with the id to write, never read as another end',
        async (_what, destination, id) => {
            // Given - a machine whose name the grammar of a copy would cut
            const { copier, source } = await renamed();

            // When - a file goes to it by that name
            let refused: unknown;
            try {
                await copier.copy(context, { destination, overwrite: '', source });
            } catch (error) {
                refused = error;
            }

            // Then - the refusal says the id
            expect(held(refused)?.mode.code).toBe('machine.bad-path');
            expect(held(refused)?.message).toEndWith(`write its id, ${id}`);
        },
    );
});
