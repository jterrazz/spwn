import { settled } from '@spwn/test/double';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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

describe('installer', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test.each([false, true])('only declared files are taken back, edited = %s', async (edit) => {
        // Given - a prepared installer that writes outside the declared placement
        const at = home();
        const body = 'printf tool > "$HOME/.tool"\n';
        const dev = inWorld('linux', {
            beside: new Map([[plugin, manifest]]),
            files: new Map([
                ['scripts/install.sh', body],
                ['settings', 'managed\n'],
            ]),
            store: false,
        });
        const key = dev.part.keys?.find((one) => one.name === 'plugins');
        const plan = await key?.prepare?.(background(), dev, JSON.stringify([plugin]), []);
        const steps = plan?.steps ?? [];
        const declared = steps.flatMap((step) => step.files());

        // When - the approved commands run in an empty temporary home
        expect(files(at)).toStrictEqual([]);
        expect(steps.map((step) => run(at, step))).toStrictEqual([0, 0]);

        // Then - only the declared file and its mark are known, the script warns about the rest
        expect(
            steps.filter((step) => step.unknown()[1]).map((step) => scriptOf(step).toString()),
        ).toStrictEqual([body]);
        expect([declared.includes('~/.config/tool.conf'), files(at)]).toStrictEqual([
            true,
            [...declared, '~/.tool'].toSorted(),
        ]);

        // When - the plugin is taken back, with or without a change by the owner
        const config = join(at, '.config/tool.conf');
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
