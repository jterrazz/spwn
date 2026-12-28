import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf, updating } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { changed } from '../../../contract/documents.ts';

const context = background();
const tool = '@fleet/docker';
const docker =
    "kind: plugin\nsummary: 'Containers.'\napp:\n    install:\n        cask: docker-desktop\n";

// value: what `brew info --json=v2 --cask` says of Docker Desktop at a version, as Homebrew's index held it on
// 2026-12-22, its long lists left out.
function answered(version: string): string {
    const one = {
        token: 'docker-desktop',
        full_token: 'docker-desktop',
        old_tokens: ['docker'],
        tap: 'homebrew/cask',
        name: ['Docker Desktop', 'Docker Community Edition', 'Docker CE'],
        homepage: 'https://www.docker.com/products/docker-desktop',
        url: 'https://desktop.docker.com/mac/main/arm64/249122/Docker.dmg',
        version,
        installed: null,
        outdated: false,
        artifacts: [{ app: ['Docker.app'], target: '/Applications/Docker.app' }],
        auto_updates: true,
    };
    return `${JSON.stringify({ formulae: [], casks: [one] })}\n`;
}

// value: a Mac that holds Homebrew, whose index holds Docker Desktop at the version set.
function mac(version: string) {
    const dev = inWorld('bare macos', { beside: new Map([[tool, docker]]), store: false });
    dev.held.add('brew');
    const index = { version };
    const run = dev.run.bind(dev);
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) =>
            wordsOf(args).join(' ').startsWith('brew info --cask ')
                ? { exit: 0, output: answered(index.version) }
                : await run(...args),
    });
    return { dev, index };
}

describe('comma', () => {
    afterEach(settled);

    // invariant: Homebrew writes a cask's version and its build with commas between them, as one version of ten is.
    test.each([
        '4.103.0,249122',
        '26.2.0,76,20261118164300',
        '7.2,2023.3,',
        '5.1.1,2021,071-46903-20211101-0BD2764A-901C-41BA-9573-C17B8FDC4D90',
    ])('a cask at %s is installed and recorded at that whole version', async (version) => {
        // Given - a Mac without the app
        const { dev } = mac(version);

        // When - it is installed
        const [exit, output, refused] = await dev.command(...installing(tool));

        // Then - the plan and the record say the version as Homebrew does
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(strict(output, changed).steps.map((step) => step.does)).toStrictEqual([
            `install the cask docker-desktop (${version}) for ${tool}`,
        ]);
        const row = await recordOf(dev.shelf, context, tool);
        expect(row?.versions).toStrictEqual([{ name: 'docker-desktop', version }]);
    });

    test('a cask whose build alone moved is updated to it', async () => {
        // Given - the app installed, then a newer build of the same version
        const { dev, index } = mac('4.103.0,249122');
        await dev.command(...installing(tool));
        index.version = '4.103.0,249200';

        // Then - the update names the new build, and the record keeps it
        const [exit, output, refused] = await dev.command(...updating(tool));
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(strict(output, changed).steps.map((step) => step.does)).toStrictEqual([
            `update the cask docker-desktop (4.103.0,249200) for ${tool}`,
        ]);
        const row = await recordOf(dev.shelf, context, tool);
        expect(row?.versions).toStrictEqual([
            { name: 'docker-desktop', version: '4.103.0,249200' },
        ]);
    });

    test.each([',4.1', '4.1, 2', '4.1,$(id)'])(
        'a cask at `%s`, which is no version, is refused',
        async (version) => {
            // Given - an index whose version is none
            const { dev } = mac(version);

            // Then - the plan is refused, and nothing is recorded
            const [exit] = await dev.command(...installing(tool));
            expect(exit).not.toBe(0);
            const written = await recordOf(dev.shelf, context, tool);
            expect(written).toBeUndefined();
        },
    );
});
