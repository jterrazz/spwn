import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf, removal, updating } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { scriptOf } from '../../../internal/domain/handed.ts';

const context = background();
const name = '@spwn/tool';
const back = "set -eu\nrm -f /etc/tool.conf\nprintf 'gone'\n";

const manifest = (rights: string) => `kind: plugin
summary: Tool that holds one version for a reason.
app:
    install:
        script:
            - family: linux
              from: scripts/install.sh
              removed-by: scripts/remove.sh${rights}
              installed-if: { path: /etc/tool.conf }
`;
const takes = [['scripts/remove.sh', back]] as const;
const asAdmin = '\n              sudo: true';

function fresh(text: string, removes: readonly (readonly [string, string])[] = takes) {
    return inWorld('linux', {
        beside: new Map([[name, text]]),
        files: new Map([['scripts/install.sh', 'install-it\n'], ...removes]),
        store: false,
    });
}

const takenBack = (dev: ReturnType<typeof inWorld>) =>
    dev.ran.filter((line) => line.endsWith(`/bin/sh -c ${back}`)).length;

describe('removed', () => {
    afterEach(settled);

    // invariant: what an administrator's script left on the machine goes by an administrator's step, which the plan of the
    // removal shows line by line; the record goes only after it.
    test.each([
        ['an administrator', asAdmin, true],
        ['the person', '', false],
    ])(
        'the script of a removal is shown whole and runs with the rights of %s',
        async (_who, rights, root) => {
            // Given - the plugin installed
            const dev = fresh(manifest(rights));
            const [installed] = await dev.command(...installing(name));

            // When - a file that no longer names it is planned
            const key = dev.part.keys?.find((one) => one.name === 'plugins');
            const plan = await key?.prepare?.(context, dev, '[]', [name]);
            const step = plan?.removes
                .flatMap((one) => one.steps)
                .find((one) => scriptOf(one).toString() === back);

            // Then - one step, with those rights, every line of it shown
            expect([installed, step?.root(), step?.unknown()[1]]).toStrictEqual([0, root, true]);
            const told = step?.does() ?? '';
            const lines = back.trimEnd().split('\n');
            expect(lines.filter((line) => !told.includes(line))).toStrictEqual([]);

            // Then - a removal by name runs it once and forgets the plugin
            const [exit, , error] = await dev.command(...removal(name));
            expect([exit, error, takenBack(dev)]).toStrictEqual([0, '', 1]);
            const record = await recordOf(dev.shelf, context, name);
            expect(record).toBeUndefined();
        },
    );

    test('a removal whose script fails keeps the record, so it can run again', async () => {
        // Given - a machine that cannot take it back
        const dev = fresh(manifest(asAdmin));
        await dev.command(...installing(name));
        dev.scripts.set(back, () => ({ exit: 1, output: '' }));

        // When - the removal fails, then the owner retries once the machine can run the script
        const [failed, , reason] = await dev.command(...removal(name));
        const kept = await recordOf(dev.shelf, context, name);
        dev.scripts.delete(back);
        const [exit, , error] = await dev.command(...removal(name));
        const after = await recordOf(dev.shelf, context, name);

        // Then - the failure preserves the exact script and rights until the retry succeeds
        expect([failed, reason]).toStrictEqual([
            1,
            'plugins.step-failed: @spwn/tool: run the removal script of @spwn/tool (exit 1)',
        ]);
        expect(kept?.plugin).toBe(name);
        expect(kept?.removal).toStrictEqual({ root: true, script: back });
        expect([exit, error, takenBack(dev), after]).toStrictEqual([0, '', 2, undefined]);
    });

    test('a plugin that lacks the removal it names is refused before any step', async () => {
        // Given - a manifest that names a file the plugin has not
        const dev = fresh(manifest(asAdmin), []);

        // Then - nothing is installed that could not be taken back
        const [exit, , error] = await dev.command(...installing(name));
        expect(exit).not.toBe(0);
        expect(error).toContain('scripts/remove.sh');
        expect(dev.ran.some((line) => line.endsWith('/bin/sh -c install-it\n'))).toBe(false);
    });

    // invariant: an update asked by name never answers with silence: a script the plugin carries has one version, and the
    // plugin's own words say why.
    test('an update of a plugin whose own script holds one version says why', async () => {
        // Given - the plugin installed
        const dev = fresh(manifest(asAdmin));
        await dev.command(...installing(name));

        // Then - named, it says that there is nothing to update and why; not named, it says nothing
        const [exit, said] = await dev.command(...updating(name));
        expect(exit).toBe(0);
        expect(said).toContain(`${name}: nothing to update`);
        expect(said).toContain('Tool that holds one version for a reason.');
        const [, all] = await dev.command(...updating());
        expect(all).not.toContain('nothing to update');
    });
});
