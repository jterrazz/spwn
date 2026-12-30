import { settled } from '@spwn/test/double';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Step } from '../../../../../extension/vocabulary.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { home, plugin, removed, roots, run } from '../../../__tests__/plugin/files/home.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { scriptOf } from '../../../internal/domain/handed.ts';

const manifest = `kind: plugin
summary: Tool and settings
app:
    install:
        script:
            - from: scripts/install.sh
              installed-if: { path: ~/.tool }
files:
    - { from: settings, to: ~/.config/tool.conf }
`;

function files(at: string): string[] {
    return readdirSync(at, { encoding: 'utf8', recursive: true })
        .filter((name) => statSync(join(at, name)).isFile())
        .map((name) => `~/${name}`)
        .toSorted();
}

const script = 'printf tool > "$HOME/.tool"\n';

async function placement(): Promise<readonly Step[]> {
    const dev = inWorld('linux', {
        beside: new Map([[plugin, manifest]]),
        files: new Map([
            ['scripts/install.sh', script],
            ['settings', 'managed\n'],
        ]),
        store: false,
    });
    const key = dev.part.keys?.find((one) => one.name === 'plugins');
    const plan = await key?.prepare?.(background(), dev, JSON.stringify([plugin]), []);
    return plan?.steps ?? [];
}

describe('installer', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test('install declares the settings and their mark but leaves the script output unowned', async () => {
        // Given - the script also writes a tool outside the declared placement
        const at = home();
        const steps = await placement();
        const before = files(at);

        // When - the approved commands run in the temporary home
        const exits = steps.map((step) => run(at, step));

        // Then - the warning identifies the script and only managed paths appear on the plan
        const mark = '~/.config/spwn-next/placed/a6e5afa973d340980d9b488c98a97cc2';
        expect(exits).toStrictEqual([0, 0]);
        expect(
            steps.filter((step) => step.unknown()[1]).map((step) => scriptOf(step).toString()),
        ).toStrictEqual(['printf tool > "$HOME/.tool"\n']);
        expect(steps.flatMap((step) => step.files())).toStrictEqual(['~/.config/tool.conf', mark]);
        expect({ before, after: files(at) }).toStrictEqual({
            before: [],
            after: [mark, '~/.config/tool.conf', '~/.tool'],
        });
        expect(readFileSync(join(at, '.config/tool.conf'), 'utf8')).toBe('managed\n');
    });

    test.each([false, true])('only declared files are taken back, edited = %s', async (edit) => {
        // Given - the installer placed a managed file and its script wrote an extra tool
        const at = home();
        const steps = await placement();
        expect(steps.map((step) => run(at, step))).toStrictEqual([0, 0]);
        const config = join(at, '.config/tool.conf');

        // When - the plugin is taken back, with or without a change by the owner
        if (edit) {
            writeFileSync(config, 'owner\n');
        }
        const exits = await removed(at);

        // Then - the script output stays unowned, the mark is gone and the owner's edit survives
        expect([
            exits,
            files(at),
            readFileSync(join(at, '.tool'), 'utf8'),
            edit ? readFileSync(config, 'utf8') : undefined,
        ]).toStrictEqual([
            [0],
            edit ? ['~/.config/tool.conf', '~/.tool'] : ['~/.tool'],
            'tool',
            edit ? 'owner\n' : undefined,
        ]);
    });
});
