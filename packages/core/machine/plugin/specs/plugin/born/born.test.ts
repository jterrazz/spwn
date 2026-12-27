import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { open } from '../../../../../kernel/record/record.ts';
import { store } from '../../../composition.ts';
import { installDocument } from '../../../contract/documents.ts';
import type { Install } from '../../../contract/documents.ts';
import { installs } from '../../../internal/infrastructure/memory/installs.ts';

const context = background();

function install(machine: string): Install {
    return {
        added: ['zed'],
        machine,
        names: ['zed'],
        plugin: '@spwn/zed',
        source: `sha256:${'a'.repeat(64)}`,
        way: 'cask',
    };
}

describe('born', () => {
    test('an install is kept under the creation of its machine and read back by its word: a machine made again under its name reads none of the records of the one deleted', async () => {
        // Given - `dev` of a first creation with zed installed, then made again under its name
        const shelf = inProcess();
        const book = open(store, installDocument, shelf);
        let creation = 'dev@20261201T090000Z';
        const records = installs(book, async () => await Promise.resolve(creation));
        await records.put(context, install('dev'));
        const first = await records.of(context, 'dev');

        // When - `dev` is made again, so its word names another creation
        creation = 'dev@20261207T145131Z';
        const again = await records.of(context, 'dev');
        const all = await shelf.all(context);
        const rows = all.map((row) => `${row.store} ${row.key}`);

        // Then - the first reads its record as `dev`'s, the second reads none, and the row is keyed by the first
        expect([first[0].map((one) => one.machine), again[0], rows]).toStrictEqual([
            ['dev'],
            [],
            ['plugins.installs @spwn/zed on dev@20261201T090000Z'],
        ]);
        expect(store.about?.('@spwn/zed on dev@20261201T090000Z')).toBe('dev@20261201T090000Z');
    });
});
