import { settled } from '@spwn/test/double';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { withDocuments } from '../../../../../extension/filed.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    applied,
    begin,
    end,
    home,
    manifestOf,
    owner,
    planned,
    plugin,
    roots,
    zsh,
} from '../../../__tests__/plugin/files/home.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { markAt } from '../../../internal/application/filing.ts';
import { acted } from '../../../internal/application/giving.ts';
import { consented } from '../../../internal/application/judged.ts';
import { isSaid } from '../../../internal/domain/agented.ts';
import { loadedAt, markLine } from '../../../internal/domain/filed.ts';

const context = background();
const name = '@fleet/shell';
const listed = `["${name}"]`;

const head = "kind: plugin\nsummary: 'A shell.'\nfiles:\n";
const rc = '    - from: rc.zsh\n      include-in: ~/.zshrc\n';
const tool = '    - from: tool.toml\n      to: ~/.config/tool.toml\n';
const more = '    - from: more.sh\n      include-in: ~/.zprofile\n';
const other = '    - from: other.toml\n      to: ~/.config/other.toml\n';

type Shell = ReturnType<typeof inWorld> & {
    readonly library: Map<string, string>;
    readonly kept: Map<string, string>;
};

// value: an Ubuntu whose Library gives one plugin of files alone, a file loaded from `~/.zshrc` and a whole file, with
// the owner's own line in his `.zshrc`.
function shell(): Shell {
    const library = new Map([[name, `${head}${rc}${tool}`]]);
    const kept = new Map([
        ['rc.zsh', 'export EDITOR=zed\n'],
        ['tool.toml', 'a = 1\n'],
        ['more.sh', 'alias ll="ls -la"\n'],
        ['other.toml', 'b = 2\n'],
    ]);
    const made = inWorld('linux', { beside: library, files: kept, store: true });
    made.homeFiles.set('.zshrc', 'export PATH="$HOME/bin:$PATH"\n');
    return Object.assign(made, { kept, library });
}

// value: the key `plugins` of a file that lists the plugin, carried under the context given: how many steps its plan
// holds, how its carry failed, and how many scripts of a plugin's files the machine ran for it.
async function keyed(
    machine: Shell,
    worded = context,
): Promise<readonly [steps: number, failed: string, ran: number]> {
    const found = (machine.part.keys ?? []).find((one) => one.name === 'plugins');
    const filed = withDocuments(context, new Map([['plugins', listed]]), new Map());
    const plan = await found?.prepare?.(filed, machine, listed, []);
    const start = machine.ran.length;
    const [, failed] = (await plan?.carry?.(
        worded,
        async () => await Promise.reject(new Error('no root')),
    )) ?? [[], undefined];
    const ran = machine.ran.slice(start).filter((line) => line.includes('act=file-')).length;
    return [plan?.steps.length ?? 0, failed?.message ?? '', ran];
}

const night = `plugins.source-changed: ${name}: it changed since its install, and its new steps run only on the word given to the day's apply of the plan that shows it, which the night never gives`;

describe('night', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: a plugin of files alone keeps no install record: its marks are its record. A file it loads at his
    // shell's start is code, so any change of it since Spwn placed it, a file written again, taken back or added,
    // runs only on the word given to the day's apply; the night answers `plugins.source-changed` and writes nothing.
    test.each([
        [
            'its whole file changed',
            (machine: Shell): void => {
                machine.kept.set('tool.toml', 'a = 2\n');
            },
            '.config/tool.toml',
            'a = 2\n',
        ],
        [
            'the file its block loads changed',
            (machine: Shell): void => {
                machine.kept.set('rc.zsh', 'export EDITOR=vi\n');
            },
            loadedAt(name, 'rc.zsh'),
            'export EDITOR=vi\n',
        ],
        [
            'a file dropped',
            (machine: Shell): void => {
                machine.library.set(name, `${head}${rc}`);
            },
            '.config/tool.toml',
            undefined,
        ],
        [
            'a loaded file added',
            (machine: Shell): void => {
                machine.library.set(name, `${head}${rc}${tool}${more}`);
            },
            loadedAt(name, 'more.sh'),
            'alias ll="ls -la"\n',
        ],
        [
            'a whole file added',
            (machine: Shell): void => {
                machine.library.set(name, `${head}${rc}${tool}${other}`);
            },
            '.config/other.toml',
            'b = 2\n',
        ],
    ])(
        'a plugin of files alone with %s is refused at night with nothing written, and carried on the word of the day',
        async (_what, change, path, text) => {
            // Given - the plugin's files placed on the word of the day, then the change in its source
            const machine = shell();
            const first = await keyed(machine, given(context));
            const settledPlan = await keyed(machine);
            change(machine);
            const before = JSON.stringify([...machine.homeFiles]);

            // When - the key is carried with no word, as the night carries it, then on the word, then once more
            const dark = await keyed(machine);
            const untouched = JSON.stringify([...machine.homeFiles]) === before;
            const day = await keyed(machine, given(context));
            const after = await keyed(machine);

            // Then - the night ran no script of a file and left the home byte for byte; the day carried it
            expect([
                [first[1], settledPlan],
                [dark[0] > 0, dark[1], dark[2], untouched],
                [day[1], day[2] > 0, machine.homeFiles.get(path)],
                after,
                machine.homeFiles.get('.zshrc')?.startsWith('export PATH="$HOME/bin:$PATH"\n'),
            ]).toStrictEqual([
                ['', [0, '', 0]],
                [true, night, 0, true],
                ['', true, text],
                [0, '', 0],
                true,
            ]);
        },
    );

    test('a plugin of files alone whose sentence changed is not placed again', async () => {
        // Given - the plugin's files placed on the word of the day, then another sentence in its file
        const machine = shell();
        const first = await keyed(machine, given(context));
        machine.library.set(name, `${head.replace('A shell.', 'A quiet shell.')}${rc}${tool}`);

        // When - the key is carried with no word, as the night carries it
        const dark = await keyed(machine);

        // Then - there is nothing to do
        expect([first[1], dark]).toStrictEqual(['', [0, '', 0]]);
    });

    // invariant: a step a plugin adds is a change by the plugin's marks alone: where the one file Spwn placed of it is
    // the owner's now, so no step writes it again, a file its source adds to load at his shell's start is still
    // withheld from the night, since a mark of the plugin names another sum than its file has now.
    test('a loaded file added to a plugin whose one placed file he edited since is refused at night with nothing written', async () => {
        // Given - a plugin of one whole file placed by day, edited by him, then its source adds a file to load
        const machine = shell();
        machine.library.set(name, `${head}${tool}`);
        const first = await keyed(machine, given(context));
        machine.homeFiles.set('.config/tool.toml', 'a = 1\nmine = true\n');
        machine.library.set(name, `${head}${tool}${more}`);
        const before = JSON.stringify([...machine.homeFiles]);

        // When - the key is carried with no word, then on the word of the day
        const dark = await keyed(machine);
        const untouched = JSON.stringify([...machine.homeFiles]) === before;
        const day = await keyed(machine, given(context));

        // Then - the night wrote nothing; the day placed the new file, and his edited file is still his
        expect([
            first[1],
            [dark[1], dark[2], untouched],
            [day[1], machine.homeFiles.get(loadedAt(name, 'more.sh'))],
            machine.homeFiles.get('.config/tool.toml'),
        ]).toStrictEqual([
            '',
            [night, 0, true],
            ['', 'alias ll="ls -la"\n'],
            'a = 1\nmine = true\n',
        ]);
    });

    // invariant: a file or a block Spwn placed that a plan writes otherwise is a change whatever the plugin's sum
    // says: a block whose lines are not the ones this build writes under the same sum, a whole file another plugin
    // placed. Each such step is marked, and the night refuses the plan that holds one.
    test('a block of other lines under the same sum, and a whole file another plugin placed, are marked and refused at night', async () => {
        // Given - a home whose block Spwn wrote with other lines for this very sum, and one whose file another placed
        const [lined, taken] = [home(), home()];
        await applied(lined, zsh);
        const older = 'export EDITOR=zed';
        const sum = new Bun.CryptoHasher('sha256').update(`${older}\n`).digest('hex');
        writeFileSync(join(lined, '.zshrc'), `${begin}\n${older}\n${end}\n`);
        writeFileSync(
            join(lined, markAt('block', plugin, '.zshrc')),
            `${markLine({ holds: sum, kind: 'block', plugin, rel: '.zshrc', sum: owner.sum })}\n`,
        );
        const whole = manifestOf([{ from: 'tool.toml', to: '~/.config/tool.toml' }], ['a = 1\n']);
        await applied(taken, whole, { plugin: '@fleet/before', sum: owner.sum });

        // When - each is planned for the plugin, and its plan is judged with no word given
        const plans = [await planned(lined, zsh), await planned(taken, whole)];
        const judged = plans.map((steps) => {
            try {
                consented(context, acted(plugin, steps).acts);
                return '';
            } catch (error) {
                return error instanceof Error ? error.message.split(':')[0] : '';
            }
        });

        // Then - one step each, marked, and refused
        expect([
            plans.map((steps) =>
                steps.filter((one) => !isSaid(one.step)).map((one) => one.changed !== undefined),
            ),
            judged,
        ]).toStrictEqual([
            [[true], [true]],
            ['plugins.source-changed', 'plugins.source-changed'],
        ]);
    });
});
