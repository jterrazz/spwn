import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing } from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();

const keys =
    "settings:\n    - name: keys\n      summary: 'Keys.'\n      files:\n          - from: keys\n            to: ~/.config/tool/keys\n";

// value: what an update and the key `plugins` answer for tool on dev, and how many commands root ran since `ran`.
async function refusals(benched: Bench, ran: number): Promise<readonly unknown[]> {
    const { dev, part, root } = benched;
    const updated = await dev.command('plugins', 'update', '--on', 'dev', 'tool');
    const keyed = await part.keys?.[0]?.prepare?.(context, dev, '["tool"]', []).then(
        () => '',
        (error: unknown) => (error instanceof Error ? error.message : ''),
    );
    return [updated, keyed, root.ran.length - ran];
}

const changed = [[2, '', 'plugins.source-changed: tool'], 'plugins.source-changed: tool', 0];

describe('consent', () => {
    afterEach(settled);

    test.each([
        ['a setting that puts a file on the machine', keys],
        [
            'a skill taken from a repository',
            "skills:\n    - name: lore\n      summary: 'Lore.'\n      from:\n          repo: someone/lore\n",
        ],
        ['a permission it asks for', 'permissions: [full-disk-access]\n'],
        ['a plugin it requires', 'requires: [plain]\n'],
        [
            'a service of the host',
            'provides: [tool]\nservice:\n    entry: [node, index.js, mcp-serve]\n',
        ],
        ['a line no reading of it keeps', '# one byte more\n'],
    ])(
        'a plugin given %s after its install answers source-changed to an update and to the key, and runs nothing',
        async (_what, added) => {
            // Given - tool installed, then the Library gives its file with more in it
            const benched = bench();
            const { dev, root } = benched;
            root.files.set('tool/keys', 'one');
            await dev.command(...installing('tool'));
            root.library.set('tool', `${root.library.get('tool') ?? ''}${added}`);

            // When - it is updated, then the key is prepared for it
            const got = await refusals(benched, root.ran.length);

            // Then - both refused as changed at its source, and no manager ran
            expect(got).toStrictEqual(changed);
        },
    );

    test.each([
        [
            'lands elsewhere',
            ({ root }: Bench): void => {
                const now = (root.library.get('tool') ?? '').replace(
                    '~/.config/tool/keys',
                    '~/.config/tool/other',
                );
                root.library.set('tool', now);
            },
        ],
        [
            'holds other bytes in the store',
            ({ root }: Bench): void => {
                root.files.set('tool/keys', 'two');
            },
        ],
    ])(
        'a plugin whose setting holds a file that %s since its install answers source-changed to an update and to the key, and runs nothing',
        async (_what, change) => {
            // Given - tool installed with a setting that puts a file on the machine, then that file changed
            const benched = bench();
            const { dev, root } = benched;
            root.library.set('tool', `${root.library.get('tool') ?? ''}${keys}`);
            root.files.set('tool/keys', 'one');
            const installed = await dev.command(...installing('tool'));
            change(benched);

            // When - it is updated, then the key is prepared for it
            const got = await refusals(benched, root.ran.length);

            // Then - installed first; then both refused as changed at its source, and no manager ran
            expect([installed[0], ...got]).toStrictEqual([0, ...changed]);
        },
    );

    test('a plugin that declares a file the store does not hold is refused as unfit before anything runs, since its bytes cannot be consented to', async () => {
        // Given - tool with a setting whose file the store does not hold
        const { dev, root, shelf } = bench();
        root.library.set('tool', `${root.library.get('tool') ?? ''}${keys}`);

        // When - it is installed on the owner's word
        const told = await dev.command(...installing('tool'));
        const rows = await shelf.rows(context);

        // Then - refused in its sentence; nothing was recorded or asked of root
        expect([told, [...rows.keys()], root.asked]).toStrictEqual([
            [
                2,
                '',
                "plugins.unfit: tool: its file \"keys\" is not read from the store's folder, so what it puts on a machine cannot be consented to",
            ],
            [],
            [],
        ]);
    });
});
