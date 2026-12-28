import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { recordOf } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';

const context = background();

// value: a tool apt installs as two packages.
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool, tool-data]\n";

// value: an Ubuntu of the world beside the store, with the tool.
function world(): ReturnType<typeof inWorld> {
    return inWorld('linux', { beside: new Map([['@fleet/tool', tool]]), store: true });
}

function installing(): readonly string[] {
    return ['plugins', 'install', '--on', 'dev', '@fleet/tool', '--confirm', '@fleet/tool'];
}

describe('versions', () => {
    afterEach(settled);

    // invariant: an update writes in the record the version each name was updated to, read once the manager ran, and
    // keeps the rest of the record as it was (the record's `versions` is the version read after the step ran).
    test('an update moves the version its record holds to the one apt updated it to', async () => {
        // Given - the tool installed at 1.0, then apt's archive holding it at 2.0
        const dev = world();
        await dev.command(...installing());
        dev.archive.set('tool', '2.0');
        dev.archive.set('tool-data', '2.0');

        // When - it is updated on the owner's word
        const [exit, , refused] = await dev.command(
            'plugins',
            'update',
            '--on',
            'dev',
            '@fleet/tool',
            '--confirm',
            '@fleet/tool',
        );
        const record = await recordOf(dev.shelf, context, '@fleet/tool');

        // Then - the record names both packages at 2.0, and nothing else of it moved
        expect([exit, refused]).toStrictEqual([0, '']);
        expect([record?.way, record?.names, record?.added, record?.versions]).toStrictEqual([
            'apt',
            ['tool', 'tool-data'],
            ['tool', 'tool-data'],
            [
                { name: 'tool', version: '2.0' },
                { name: 'tool-data', version: '2.0' },
            ],
        ]);
    });

    // invariant: a step that fails writes no version: a name the machine no longer holds keeps none, and one it still
    // holds keeps the version its record read after the step that last ran, never the one the failed plan named.
    test('after a failed update, a name the machine does not hold keeps no version, and one it holds keeps its own', async () => {
        // Given - the tool installed at 1.0, its first package then removed by hand, the archive at 2.0, and apt failing
        const dev = world();
        await dev.command(...installing());
        dev.held.delete('apt:tool');
        dev.archive.set('tool', '2.0');
        dev.archive.set('tool-data', '2.0');
        dev.fails.add('apt-get install');

        // When - it is updated
        const [exit] = await dev.command(
            'plugins',
            'update',
            '--on',
            'dev',
            '@fleet/tool',
            '--confirm',
            '@fleet/tool',
        );
        const record = await recordOf(dev.shelf, context, '@fleet/tool');

        // Then - refused by the failed step; the record keeps tool-data at the 1.0 read before, and tool at none
        expect(exit).not.toBe(0);
        expect([record?.begun, record?.versions]).toStrictEqual([
            undefined,
            [{ name: 'tool-data', version: '1.0' }],
        ]);
    });
});
