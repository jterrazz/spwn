import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { strict } from '../../../extension/strict.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { compose } from '../../../machine/machinefile/composition.ts';
import { plan } from '../../../machine/machinefile/contract/documents.ts';
import {
    machineOf,
    projectOf,
    shownDigest,
} from '../../../machine/machinefile/specs/machinefile/__setup__/proofs.ts';
import { changed } from '../../../machine/plugin/contract/documents.ts';
import {
    bench,
    packOf,
    recordOf,
    simulates,
} from '../../../machine/plugin/specs/plugin/__setup__/bench.ts';
import { homeAnswers } from '../../../machine/plugin/specs/plugin/__setup__/home.adapter.ts';
import { inWorld } from '../../../machine/plugin/specs/plugin/__setup__/store.ts';
import { debian, library } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';

const context = background();

async function machine() {
    const project = await projectOf();
    const { dev, part, root, shelf, packs } = bench();
    root.library.set('other', root.library.get('tool') ?? '');
    packs.set('kit', packOf(['tool']));
    simulates(dev, 'tool');
    const file = machineOf('dev', compose(project.files, part.keys ?? [], root.port));
    Object.defineProperty(file, 'run', {
        value: async (...args: Parameters<typeof dev.run>) => await dev.run(...args),
    });
    const flags = ['--on', 'dev', 'Machinefile', '--remove'];
    async function read() {
        const [exit, output, error] = await file.command(
            'machinefile',
            'plan',
            ...flags.slice(0, -1),
        );
        if (exit !== 0) {
            throw new Error(error);
        }
        return strict(output, plan);
    }
    async function preview() {
        const response = await file.command('machinefile', 'apply', ...flags, '--confirm', 'dev');
        return response[2];
    }
    return {
        dev,
        root,
        shelf,
        read,
        preview,
        write(text: string) {
            project.lay('Machinefile', text);
        },
        apply: async () => {
            const digest = shownDigest(await preview());
            return await file.command(
                'machinefile',
                'apply',
                ...flags,
                '--confirm',
                'dev',
                '--seen',
                digest,
            );
        },
    };
}

const placedOne = '@fleet/shell';
const own = 'PATH="$HOME/bin:$PATH"\n';
const body = `kind: plugin
summary: 'A shell.'
files:
    - from: rc.zsh
      include-in: ~/.zshrc
    - from: tool.toml
      to: ~/.config/tool.toml
`;

// value: the file the plugin places whole, and whether `~/.zshrc` is the owner's own, holds more, or lost their line.
function held(dev: ReturnType<typeof inWorld>): readonly (null | string | undefined)[] {
    const rc = dev.homeFiles.get('.zshrc') ?? '';
    const more = rc.includes(own.trim()) ? 'more' : 'lost';
    return [dev.homeFiles.get('.config/tool.toml'), rc === own ? 'own' : more];
}

// value: dev, whose file names one plugin of files alone, a file loaded from `~/.zshrc` and a whole one, beside a line
// of the owner's own, and the commands a person types of the file and of its plugins.
async function shell() {
    const project = await projectOf();
    const dev = inWorld('linux', {
        beside: new Map([[placedOne, body]]),
        files: new Map([
            ['rc.zsh', 'EDITOR=zed\n'],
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
    project.lay('Machinefile', `plugins: ['${placedOne}']\n`);
    const seen = await typed('apply', '--yes');
    const [placed, , error] = await typed('apply', '--yes', '--seen', shownDigest(seen[2]));
    return { dev, placed: [placed, error, ...held(dev)], project, typed };
}

afterEach(settled);

describe('packages', () => {
    afterEach(released);

    test('the composed core reads the stored receipt back by machine creation before removing', async () => {
        // Given - the Debian guest installs through the root port and supplies the real receipt format
        const rooted: string[] = [];
        const guest = debian(rooted);
        let inode = 31;
        const on = await fleet([{ name: 'dev', running: true }], {
            besides: library,
            guests: {
                ...guest,
                answers: (name, command, input) => {
                    const ran = guest.answers?.(name, command, input);
                    if (command[0] === 'sudo' && command.includes('install')) {
                        return { exit: 0, errors: '', output: 'Unpacking tool (1.0) ...\n' };
                    }
                    if (command[1] === '-ec' && command.at(-1) === 'tool') {
                        return {
                            exit: 0,
                            errors: '',
                            output: `1.0\n${inode}:1700000000.123456789\n`,
                        };
                    }
                    const home = homeAnswers(new Map(), new Set(), command);
                    return home ? { errors: '', ...home } : ran;
                },
            },
        });
        const args = ['tool', '--on', 'dev', '--confirm', 'tool'];
        const [exit, , error] = await on.run('plugins', 'install', ...args);
        const rows = await on.rows();
        const row = rows.find((one) => one.store === 'plugins.installs');
        expect([exit, error, row?.key.startsWith('tool on dev@')]).toStrictEqual([0, '', true]);
        expect(new TextDecoder().decode(row?.document)).toContain('31:1700000000.123456789');

        // Then - replacing the package at the same version leaves the guest's root port untouched
        inode += 1;
        const [removed, answer, refused] = await on.run('plugins', 'remove', ...args);
        expect([removed, refused, rooted]).toStrictEqual([
            0,
            '',
            [
                'dev: apt-get update -qq',
                'dev: /usr/bin/env LANGUAGE=C apt-get install -y -qq --no-remove tool=1.0',
            ],
        ]);
        expect(strict(answer, changed).notices).toStrictEqual([
            'tool: left tool, the installed copy changed',
        ]);
    });

    test.each([true, false])(
        'r5.6 incoming requirements protect a shared package, pack first %p',
        async (first) => {
            // Given - the old key alone installed the package, and the other key replaces its plugin
            const one = await machine();
            const pack = 'packs: [kit]\n';
            const plugins = 'plugins: [other]\n';
            one.write(first ? pack : plugins);
            const [started] = await one.apply();
            expect(started).toBe(0);
            one.write(first ? plugins : pack);

            // Then - the real Machinefile runner preserves both the copy and its receipt
            const [exit, , error] = await one.apply();
            expect([
                exit,
                error,
                one.root.held.get('tool'),
                one.root.held.get('git'),
            ]).toStrictEqual([0, '', true, true]);
            expect(one.root.ran.some((line) => line.startsWith('apt-get remove'))).toBe(false);
            const checked = await one.read();
            expect(checked.steps).toStrictEqual([]);
            const records = await one.shelf.rows(context);
            const rows = [...records.values()];
            expect(rows.some((raw) => raw.includes('"receipts":[{'))).toBe(true);
        },
    );

    test('r5.7 an authorized zero-step retry settles after loss of the final read', async () => {
        // Given - every package was installed but verification failed once
        const one = await machine();
        one.write('plugins: [tool]\n');
        const { run } = one.dev;
        let lost = false;
        Object.defineProperty(one.dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                if (
                    !lost &&
                    wordsOf(args)[0] === 'dpkg-query' &&
                    one.root.ran.at(-1)?.endsWith('git=1.0') === true
                ) {
                    lost = true;
                    return { exit: 2, output: '' };
                }
                return await run(...args);
            },
        });
        const [failed] = await one.apply();
        const before = [...one.root.ran];
        const checked = await one.read();
        const begun = await recordOf(one.shelf, context, 'tool');
        expect([failed, lost, checked.steps, begun?.begun]).toStrictEqual([1, true, [], true]);

        // Then - only the approved retry settles, without a new command
        const [exit] = await one.apply();
        const record = await recordOf(one.shelf, context, 'tool');
        expect([exit, one.root.ran, record?.begun]).toStrictEqual([0, before, undefined]);
        const [, shown] = await one.dev.command('plugins', 'show', '--on', 'dev', 'tool');
        expect(shown).toContain('"installed":true');
        expect(one.root.held.get('git')).toBe(true);
    });

    test('removal preview and result explain an older record with no receipt', async () => {
        // Given - the machine keeps the same packages across a memory upgrade
        const one = await machine();
        one.write('plugins: [tool]\n');
        const [started] = await one.apply();
        expect(started).toBe(0);
        const old = await recordOf(one.shelf, context, 'tool');
        one.shelf.lay(
            'tool on dev',
            JSON.stringify({ ...old, kind: 'install', receipts: undefined }),
        );
        one.write('plugins: []\n');

        // Then - both answers identify the manual command
        const preview = await one.preview();
        const [exit, output] = await one.apply();
        expect([exit, one.root.held.get('tool')]).toStrictEqual([0, true]);
        expect(
            [preview, output].map((answer) => [
                answer.includes('no receipt'),
                answer.includes('apt-get remove tool'),
            ]),
        ).toStrictEqual([
            [true, true],
            [true, true],
        ]);
    });

    test('plugins and packs can both require the same new package in one apply', async () => {
        // Given - the direct plugin runs first and supplies the package for its neighbour
        const one = await machine();
        one.write('plugins: [other]\npacks: [kit]\n');

        // Then - the pack verifies it without claiming a second receipt
        const [exit, , error] = await one.apply();
        const direct = await recordOf(one.shelf, context, 'other');
        const pack = await recordOf(one.shelf, context, 'tool');
        expect([exit, error, direct?.added, pack?.added]).toStrictEqual([0, '', ['tool'], []]);
        expect(one.root.held.get('git')).toBe(true);
    });

    test('what a file no longer names is taken back by the command its plan gives, read short, then given its digest', async () => {
        // Given - a plugin of files alone that an apply placed, and its line taken out of the file
        const { dev, placed, project, typed } = await shell();
        expect(placed).toStrictEqual([0, '', 'a = 1\n', 'more']);
        project.lay('Machinefile', 'plugins: []\n');

        // When - the plan is read, then the command it gives, as it is, then again with the digest that one showed
        const [, answer] = await typed('plan');
        const [left = ''] = (strict(answer, plan).notices ?? []).map((one) => one.says);
        const given = ['--remove', '--confirm', 'dev'];
        const [asked, , shown] = await typed('apply', ...given);
        const [took, , error] = await typed('apply', ...given, '--seen', shownDigest(shown));

        // Then - the plan names the command, which says each step in one line and none of its script
        expect([
            left.includes(`${placedOne} stays installed`),
            left.includes('machinefile apply --on dev --remove`'),
            asked,
            shown.split('\n').length,
            shown.includes('set -'),
        ]).toStrictEqual([true, true, 2, 1, false]);
        expect(shown).toMatch(/plugins, taken back: .* \(a script of \d+ lines\)/u);
        // Then - the plan given back takes away what Spwn placed, and leaves the owner's line
        expect([took, error, ...held(dev)]).toStrictEqual([0, '', undefined, 'own']);
    });

    test.each([placedOne, 'shell'])(
        '`plugins remove %s` takes back what a file placed',
        async (typed) => {
            // Given - a plugin of files alone that an apply placed, which keeps no record but its marks
            const { dev } = await shell();

            // When - it is removed by its name
            const words = ['--on', 'dev', typed, '--confirm', typed];
            const [exit, , error] = await dev.command('plugins', 'remove', ...words);

            // Then - its files are gone, and a second removal finds nothing
            expect([exit, error, ...held(dev)]).toStrictEqual([0, '', undefined, 'own']);
            const [again, , refused] = await dev.command('plugins', 'remove', ...words);
            expect([again === 0, refused.split(':')[0]]).toStrictEqual([
                false,
                'plugins.not-installed',
            ]);
        },
    );
});
