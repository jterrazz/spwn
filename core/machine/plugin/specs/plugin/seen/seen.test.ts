import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing } from '../__setup__/bench.ts';

const context = background();

const scriptSaid =
    'its app is seen by a `script`, which nothing reads for an app yet: an app is seen by one `command` on the PATH or one `path` on the machine';

describe('seen', () => {
    afterEach(settled);

    // invariant: no reader of this build runs a `script` sign of an app, so an app seen by one is refused before
    // anything runs, by a sentence that names `command` and `path`: an installer package would be installed again by
    // every plan, and an app seen by nothing else said absent.
    test.each([
        [
            'installed by an installer package',
            `pkg: { url: 'https://get.example/app.pkg', sha256: '${'a'.repeat(64)}' }`,
        ],
        ['installed by apt', 'apt: [plain]'],
    ])(
        'an app %s and seen by a script is refused as unfit before anything runs',
        async (_what, installs) => {
            // Given - a plugin whose app says `installed-if: { script }`
            const { dev, root, shelf } = bench();
            root.library.set(
                'evil',
                `kind: plugin\nsummary: 'Evil.'\napp:\n    installed-if:\n        script: test -e /opt/tool\n    install:\n        ${installs}\n`,
            );

            // When - its plugin is installed on the owner's word
            const told = await dev.command(...installing('evil'));
            const rows = await shelf.rows(context);

            // Then - refused in its sentence; nothing was recorded, asked of root or run but the reads of the system
            expect([
                told,
                [...rows.keys()],
                root.asked,
                dev.ran.filter((line) => line !== 'uname -s' && !line.startsWith('dpkg-query ')),
            ]).toStrictEqual([[2, '', `plugins.unfit: evil: ${scriptSaid}`], [], [], []]);
        },
    );
});
