import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing } from '../__setup__/bench.ts';

const context = background();

describe('consent', () => {
    afterEach(settled);

    test.each([
        [
            'a setting that puts a file on the machine',
            "settings:\n    - name: keys\n      summary: 'Keys.'\n      files:\n          - from: keys\n            to: ~/.ssh/authorized_keys\n",
        ],
        [
            'a skill taken from a repository',
            "skills:\n    - name: lore\n      summary: 'Lore.'\n      from:\n          repo: someone/lore\n",
        ],
    ])(
        'a plugin given %s after its install answers source-changed to an update and to the key, and runs nothing',
        async (_what, added) => {
            // Given - tool installed, then the Library gives it more than its app
            const { dev, part, root } = bench();
            await dev.command(...installing('tool'));
            root.library.set('tool', `${root.library.get('tool') ?? ''}${added}`);
            const ran = root.ran.length;

            // When - it is updated, then the key is prepared for it
            const updated = await dev.command('plugins', 'update', '--on', 'dev', 'tool');
            const keyed = await part.keys?.[0]?.prepare?.(context, dev, '["tool"]', []).then(
                () => '',
                (error: unknown) => (error instanceof Error ? error.message : ''),
            );

            // Then - both refused as changed at its source, and no manager ran
            expect([updated, keyed, root.ran.length]).toStrictEqual([
                [2, '', 'plugins.source-changed: tool'],
                'plugins.source-changed: tool',
                ran,
            ]);
        },
    );
});
