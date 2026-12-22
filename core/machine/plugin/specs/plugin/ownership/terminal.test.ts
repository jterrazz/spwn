import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { program } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { changed, planned } from '../../../contract/documents.ts';
import { unlooked } from '../../../internal/application/terminal.ts';
import { installing } from '../__setup__/asked.ts';
import { inWorld, planOf } from '../__setup__/store.ts';

const plugin = '@fleet/tool';
const tool =
    "kind: plugin\nsummary: 'A tool.'\nprovides:\n    - tool\napp:\n    install:\n        mise: tool\n";
const line = `Your terminal does not look in ~/.local/bin yet. Add @spwn/zsh, or run tool with \`${program} machines exec dev -- tool\`.`;

// value: an Ubuntu that holds mise and what is given.
function ubuntu(...held: readonly string[]) {
    const dev = inWorld('linux', { beside: new Map([[plugin, tool]]), store: true });
    for (const one of ['mise', ...held]) {
        dev.held.add(one);
    }
    return dev;
}

// value: the line said on This Mac, whose shell answers as given.
async function onThisMac(run: () => Promise<{ exit: number; output: string }>, way = 'mise') {
    const dev = ubuntu();
    Object.defineProperties(dev, { name: { value: () => 'This Mac' }, run: { value: run } });
    const record = { added: [], machine: 'This Mac', names: ['tool'], plugin, source: '', way };
    const act = { fetched: false, plugin, step: writes('link the tool', ['true']) };
    const plan = { acts: [act], provides: new Map([[plugin, ['tool']]]), records: [record] };
    const given = { names: [plugin], planned: plan, wait: undefined };
    return await unlooked(background(), dev, given);
}

describe('terminal', () => {
    afterEach(settled);

    // invariant: a tool is never installed in silence where the person's terminal answers `command not found`.
    test('a zsh that does not look where the tool is linked is said in the plan and in the answer', async () => {
        // Given - an account whose zsh does not look in ~/.local/bin
        const dev = ubuntu('zsh-elsewhere');

        // When - the tool is planned, then installed
        const [, plan] = await planOf(dev, plugin);
        const [exit, answer] = await dev.command(...installing(plugin));

        // Then - both say it, with the way out
        expect(exit).toBe(0);
        expect(strict(plan, planned).notices).toStrictEqual([line]);
        expect(strict(answer, changed).notices).toStrictEqual([line]);
    });

    test('a shell that looks there, and a plan that brings @spwn/zsh, say nothing', async () => {
        // Given - an account whose terminal finds the tool, and one whose zsh does not yet
        const [found, elsewhere] = [ubuntu(), ubuntu('zsh-elsewhere')];

        // When - the tool is planned on the one, and with @spwn/zsh on the other
        const plans = [await planOf(found, plugin), await planOf(elsewhere, plugin, '@spwn/zsh')];

        // Then - neither says it
        expect(plans.map(([exit]) => exit)).toStrictEqual([0, 0]);
        expect(plans.map(([, said]) => said.includes('Your terminal'))).toStrictEqual([false, false]);
    });

    test('This Mac names the file to run, and a shell that does not answer says nothing', async () => {
        // Given - a zsh that does not look there, and one that fails
        const elsewhere = async () =>
            await Promise.resolve({ exit: 0, output: '\n%% not looked in .local/bin\n\n%% not looked in .bun/bin\n' });
        const failing = async () => await Promise.reject(new Error('no answer'));

        // When - each is asked
        const said = [
            await onThisMac(elsewhere),
            await onThisMac(elsewhere, 'bun'),
            await onThisMac(failing),
        ];

        // Then - a tool of mise and one of Bun each name their file, which `machines exec` does not reach on This Mac
        expect(said).toStrictEqual([
            [
                'Your terminal does not look in ~/.local/bin yet. Add @spwn/zsh, or run ~/.local/bin/tool.',
            ],
            ['Your terminal does not look in ~/.bun/bin yet. Add @spwn/zsh, or run ~/.bun/bin/tool.'],
            [],
        ]);
    });
});
