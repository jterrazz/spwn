import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';

import { storage } from '../../../extension.ts';
import { scripts } from '../../../internal/application/commanded.ts';

// value: the words a guest is handed for one script of its home, as the machine records the line it ran.
function line(script: string, ...words: readonly string[]): string {
    return ['sh', '-c', script, 'sh', ...words].join(' ');
}

// value: a virtual machine of the fleet, told how each script of its home ends for the words it is handed.
function guest(answers: readonly (readonly [string, number, string, ...string[]])[]): Machine {
    const dev = newMachine('dev', storage()).hosted();
    for (const [output, exit, script, ...words] of answers) {
        dev.answer(output, exit, 'sh', '-c', script, 'sh', ...words);
    }
    return dev;
}

const npmrc = 'cache=/home/dev/.cache/npm\n';

describe('guest', () => {
    afterEach(settled);

    test('an erase on a virtual machine runs through its own commands: each folder judged, then the ones there erased, and no home of This Mac asked', async () => {
        // Given - a virtual machine whose home holds npm's folder
        const dev = guest([
            ['', 0, scripts.holds, '.npm'],
            ['', 0, scripts.erase, '.npm'],
        ]);

        // When - npm's data is erased there
        const [exit, answer, refused] = await dev.command(
            'storage',
            'erase',
            '--on',
            'dev',
            'npm',
            '--confirm',
            'npm',
        );

        // Then - the folder went, by the machine's own commands (plan amendment 158 (S3))
        expect([exit, answer, refused]).toStrictEqual([
            0,
            '{"machine":"dev","plugin":"npm","erased":[".npm"]}\n',
            '',
        ]);
        expect(dev.ran).toStrictEqual([line(scripts.holds, '.npm'), line(scripts.erase, '.npm')]);
    });

    test('an erase on a virtual machine erases nothing that is not there, and a link on the way refuses it before anything goes', async () => {
        // Given - a virtual machine with no npm folder, and one whose npm folder is a link
        const empty = guest([['', 1, scripts.holds, '.npm']]);
        const linked = guest([['.npm is a link\n', 3, scripts.holds, '.npm']]);

        // When - npm's data is erased on each
        const erase = ['storage', 'erase', '--on', 'dev', 'npm', '--confirm', 'npm'];
        const none = await empty.command(...erase);
        const refused = await linked.command(...erase);

        // Then - the first erased nothing, the second is refused as linked, and neither ran an erase
        expect(none).toStrictEqual([0, '{"machine":"dev","plugin":"npm","erased":[]}\n', '']);
        expect(refused).toStrictEqual([2, '', 'storage.linked: .npm: .npm is a link']);
        expect([empty.ran, linked.ran]).toStrictEqual([
            [line(scripts.holds, '.npm')],
            [line(scripts.holds, '.npm')],
        ]);
    });

    test('a move on a virtual machine runs through its own commands: its settings read, the place judged below its home, then the folder carried there', async () => {
        // Given - a virtual machine whose npm settings keep its cache at ~/.cache/npm and whose home still holds .npm
        const dev = guest([
            ['', 0, scripts.holds, '.npm'],
            [npmrc, 0, scripts.read, '.npmrc'],
            ['', 0, scripts.claim, '.cache/npm'],
            ['', 1, scripts.holds, '.cache/npm'],
            ['', 0, scripts.make, '.cache'],
            ['', 0, scripts.move, '.npm', '.cache/npm'],
        ]).answer('/home/dev\n', 0, 'printenv', 'HOME');

        // When - npm's folder is moved there
        const [exit, answer, refused] = await dev.command(
            'storage',
            'move',
            '--on',
            'dev',
            'npm',
            '--confirm',
            'npm',
        );

        // Then - it landed where npm says, by the machine's own commands (plan amendment 158 (S3))
        expect([exit, answer, refused]).toStrictEqual([
            0,
            '{"machine":"dev","plugin":"npm","from":".npm","to":".cache/npm"}\n',
            '',
        ]);
        expect(dev.ran).toStrictEqual([
            line(scripts.holds, '.npm'),
            line(scripts.read, '.npmrc'),
            'printenv HOME',
            line(scripts.claim, '.cache/npm'),
            line(scripts.holds, '.cache/npm'),
            line(scripts.make, '.cache'),
            line(scripts.move, '.npm', '.cache/npm'),
        ]);
    });

    test('a move on a virtual machine never lands outside its home, nor on a place that holds something, nor when the move fails midway', async () => {
        // Given - settings that name a place outside the home, a place already held, and a move that fails
        const outside = guest([
            ['', 0, scripts.holds, '.npm'],
            ['cache=/var/cache/npm\n', 0, scripts.read, '.npmrc'],
        ]).answer('/home/dev\n', 0, 'printenv', 'HOME');
        const held = guest([
            ['', 0, scripts.holds, '.npm'],
            [npmrc, 0, scripts.read, '.npmrc'],
            ['', 0, scripts.claim, '.cache/npm'],
            ['', 0, scripts.holds, '.cache/npm'],
        ]).answer('/home/dev\n', 0, 'printenv', 'HOME');
        const failing = guest([
            ['', 0, scripts.holds, '.npm'],
            [npmrc, 0, scripts.read, '.npmrc'],
            ['', 0, scripts.claim, '.cache/npm'],
            ['', 1, scripts.holds, '.cache/npm'],
            ['', 0, scripts.make, '.cache'],
            ['.npm was not copied whole\n', 9, scripts.move, '.npm', '.cache/npm'],
        ]).answer('/home/dev\n', 0, 'printenv', 'HOME');

        // When - npm's folder is moved on each
        const move = ['storage', 'move', '--on', 'dev', 'npm', '--confirm', 'npm'];
        const said = [
            await outside.command(...move),
            await held.command(...move),
            await failing.command(...move),
        ];

        // Then - each is refused in its words, and only the last ran a move
        expect(said).toStrictEqual([
            [1, '', 'storage.unsaid: npm: .npmrc sets cache to no path below the home'],
            [2, '', 'storage.held: .cache/npm'],
            [1, '', 'storage.not-moved: .npm: .npm was not copied whole'],
        ]);
        expect(
            [outside, held, failing].map((one) =>
                one.ran.some((ran) => ran.startsWith(line(scripts.move))),
            ),
        ).toStrictEqual([false, false, true]);
    });

    test("a place another program keeps in a virtual machine's home is refused before anything is made", async () => {
        // Given - settings that name a folder of another program's state
        const dev = guest([
            ['', 0, scripts.holds, '.npm'],
            ['cache=/home/dev/.local/share/other/npm\n', 0, scripts.read, '.npmrc'],
            [
                '.local/share/other/npm is kept by other\n',
                12,
                scripts.claim,
                '.local/share/other/npm',
            ],
        ]).answer('/home/dev\n', 0, 'printenv', 'HOME');

        // When - npm's folder is moved
        const said = await dev.command('storage', 'move', '--on', 'dev', 'npm', '--confirm', 'npm');

        // Then - it is refused, and nothing was made or moved
        expect(said).toStrictEqual([
            1,
            '',
            'storage.unsaid: npm: .npmrc sets cache: .local/share/other/npm is kept by other',
        ]);
        expect(dev.ran.some((ran) => ran.startsWith(line(scripts.make)))).toBe(false);
    });

    test('every script of a home starts in the home the machine names and names its folders as words, never in its text', () => {
        // Given - the first words a script runs, and every script of a home
        const opens = "case $HOME in /*) ;; *) echo 'the machine named no home'; exit 4;; esac;";
        const all = Object.values(scripts);

        // Then - each script refuses a machine that names no whole home, and reads its folders from its words alone
        expect(all.filter((script) => !script.startsWith(opens))).toStrictEqual([]);
        expect(all.filter((script) => script.includes('.npm'))).toStrictEqual([]);
        expect(all.length).toBe(6);
    });
});
