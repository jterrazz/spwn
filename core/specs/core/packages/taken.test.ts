import { settled } from '@spwn/test/double';

import { strict } from '../../../extension/strict.ts';
import { compose } from '../../../machine/machinefile/composition.ts';
import { plan } from '../../../machine/machinefile/contract/documents.ts';
import {
    machineOf,
    projectOf,
    shownDigest,
} from '../../../machine/machinefile/specs/machinefile/__setup__/proofs.ts';
import { inWorld } from '../../../machine/plugin/specs/plugin/__setup__/store.ts';

const name = '@fleet/shell';
const own = 'export PATH="$HOME/bin:$PATH"\n';
const body = `kind: plugin
summary: 'A shell.'
files:
    - from: rc.zsh
      include-in: ~/.zshrc
    - from: tool.toml
      to: ~/.config/tool.toml
`;

// value: the file the plugin places whole, and whether `~/.zshrc` holds more than the owner's own line.
function held(dev: ReturnType<typeof inWorld>): readonly [null | string | undefined, boolean] {
    const rc = dev.homeFiles.get('.zshrc') ?? '';
    expect(rc).toContain(own.trim());
    return [dev.homeFiles.get('.config/tool.toml'), rc !== own];
}

// value: dev, whose file names one plugin of files alone, a file loaded from `~/.zshrc` and a whole one, beside a line
// of the owner's own, and the commands a person types of the file and of its plugins.
async function shell() {
    const project = await projectOf();
    const dev = inWorld('linux', {
        beside: new Map([[name, body]]),
        files: new Map([
            ['rc.zsh', 'export EDITOR=zed\n'],
            ['tool.toml', 'a = 1\n'],
        ]),
        store: true,
    });
    dev.homeFiles.set('.zshrc', own);
    const filed = machineOf('dev', compose(project.files, dev.part.keys ?? [], undefined));
    Object.defineProperty(filed, 'run', {
        value: async (...args: Parameters<typeof dev.run>) => await dev.run(...args),
    });
    const typed = async (verb: string, ...args: readonly string[]) =>
        await filed.command('machinefile', verb, '--on', 'dev', 'Machinefile', ...args);
    project.lay('Machinefile', `plugins: ['${name}']\n`);
    const seen = await typed('apply', '--yes');
    const [placed, , error] = await typed('apply', '--yes', '--seen', shownDigest(seen[2]));
    expect([placed, error]).toStrictEqual([0, '']);
    expect(held(dev)).toStrictEqual(['a = 1\n', true]);
    return { dev, project, typed };
}

describe('taken', () => {
    afterEach(settled);

    test('what a file no longer names is taken back by the command its plan gives, read short, then given its digest', async () => {
        // Given - a plugin of files alone that an apply placed, and its line taken out of the file
        const { dev, project, typed } = await shell();
        project.lay('Machinefile', 'plugins: []\n');

        // When - the plan is read, then the command it gives, as it is, then again with the digest that one showed
        const [, answer] = await typed('plan');
        const [left = ''] = (strict(answer, plan).notices ?? []).map((one) => one.says);
        const given = ['--remove', '--confirm', 'dev'];
        const [asked, , shown] = await typed('apply', ...given);
        const [took, , error] = await typed('apply', ...given, '--seen', shownDigest(shown));

        // Then - the plan names the command, which says each step in one line and none of its script
        expect([
            left.includes(`${name} stays installed`),
            left.includes('machinefile apply --on dev --remove`'),
            asked,
            shown.split('\n').length,
            shown.includes('set -'),
        ]).toStrictEqual([true, true, 2, 1, false]);
        expect(shown).toMatch(/plugins, taken back: .* \(a script of \d+ lines\)/u);
        // Then - the plan given back takes away what Spwn placed, and leaves the owner's line
        expect([took, error, ...held(dev)]).toStrictEqual([0, '', undefined, false]);
    });

    test.each([name, 'shell'])(
        '`plugins remove %s` takes back what a file placed',
        async (typed) => {
            // Given - a plugin of files alone that an apply placed, which keeps no record but its marks
            const { dev } = await shell();

            // When - it is removed by its name
            const words = ['--on', 'dev', typed, '--confirm', typed];
            const [exit, , error] = await dev.command('plugins', 'remove', ...words);

            // Then - its files are gone, and a second removal finds nothing
            expect([exit, error, ...held(dev)]).toStrictEqual([0, '', undefined, false]);
            const [again, , refused] = await dev.command('plugins', 'remove', ...words);
            expect([again === 0, refused.split(':')[0]]).toStrictEqual([
                false,
                'plugins.not-installed',
            ]);
        },
    );
});
