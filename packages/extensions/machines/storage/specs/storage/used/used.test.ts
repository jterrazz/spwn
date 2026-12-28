import { newMachine, withheld } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, realpathSync, symlinkSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { mac } from '../../../__tests__/storage/homes.ts';
import { context } from '../../../__tests__/storage/said.ts';
import {
    alone,
    blinded,
    cachesHome,
    cut,
    hiding,
    holding,
    looks,
    released,
    shellOf,
    toldBy,
    unlocked,
    working,
} from '../../../__tests__/storage/shell.adapter.ts';
import { storage } from '../../../extension.ts';
import { plan } from '../../../internal/application/disk.ts';
import { leftWhole, usedBy, useOf } from '../../../internal/domain/using.ts';

const held = '.cache/tool/a';

function on(home: string, name = 'dev', path = alone()): Machine {
    return newMachine(name, storage(), 'linux').on(shellOf(home, undefined, path));
}

// value: the last step of the plan of a night on that machine, the one of `.cache`, and what it said it left.
async function nightly(machine: Machine): Promise<readonly [number, string | undefined]> {
    const steps = await plan(withheld(context), machine, { free: 9000 });
    const ran = await machine.run(context, ...(steps.at(-1)?.run() ?? []));
    return [ran.exit, leftWhole(ran.output)];
}

async function asked(machine: Machine): Promise<string> {
    const answered = await machine.command('storage', 'free', '--on', 'dev');
    return answered[2].split('close what uses it first').at(-1) ?? '';
}

afterEach(async () => {
    await released();
    unlocked();
});

describe('used', () => {
    afterEach(settled);

    test('a question names the program that uses a folder, and the yes still empties it', async () => {
        // Given - a home whose .cache a program holds a file open in
        const home = cachesHome();
        holding(join(home, held));

        // When - it is freed with no yes, then with one
        const question = await asked(on(home));
        const [exit] = await on(home).command('storage', 'free', '--on', 'dev', '--yes');

        // Then - the question names it alone, and the folder went
        expect([question, exit, existsSync(join(home, '.cache'))]).toStrictEqual([
            '; sleep is using .cache',
            0,
            false,
        ]);
    });

    test('a night leaves the folder a program uses whole and says so, and empties it once the program ended', async () => {
        // Given - a home whose .cache a program holds a file open in
        const home = cachesHome();
        holding(join(home, held));

        // When - the night runs its step, then runs it again once the program ended
        const first = await nightly(on(home));
        const kept = existsSync(join(home, held));
        await released();
        const second = await nightly(on(home));

        // Then - the first ended well with the folder whole and its program named, and the second emptied it
        expect([first, kept]).toStrictEqual([
            [0, `sleep is using ${home}/.cache, so it was left whole`],
            true,
        ]);
        expect([second, existsSync(join(home, '.cache'))]).toStrictEqual([[0, undefined], false]);
    });

    test('a look that shows nothing is never read as nothing open: a night leaves the folder, a question says it', async () => {
        // Given - a home on a machine whose tools show no open file at all
        const home = cachesHome();
        const path = blinded();
        const blind = on(home, 'dev', path);

        // When - it is asked by day, then the night runs its step
        const question = await asked(blind);
        const left = await nightly(blind);

        // Then - both say that it is not known, each folder looked at again where a second look may tell, and it is whole
        expect(toldBy(path)).toStrictEqual(looks(4));
        expect(question).toBe(
            '; Spwn cannot tell whether a program is using Library/Developer/Xcode/DerivedData, .npm/_cacache, .cache',
        );
        expect([left, existsSync(join(home, held))]).toStrictEqual([
            [0, `Spwn cannot tell whether a program is using ${home}/.cache, so it was left whole`],
            true,
        ]);
    });

    test('a look whose listing was cut, or that is not told who the user is, is never read as nobody', async () => {
        // Given - a home nobody uses, on machines where one tool of the look ends short
        const home = cachesHome();

        // When - the night runs its step on each
        const left: unknown[] = [];
        for (const path of cut()) {
            left.push(await nightly(on(home, 'dev', path)));
        }

        // Then - each says that it cannot tell, and the folder is whole
        const says = `Spwn cannot tell whether a program is using ${home}/.cache, so it was left whole`;
        expect(left).toStrictEqual([
            [0, says],
            [0, says],
            [0, says],
        ]);
        expect(existsSync(join(home, held))).toBe(true);
    });

    test('a program that hides its open files, or works in the folder with none open, is never read as nobody', async () => {
        // Given - a home whose .cache a program hides that it uses, and one a program works in
        const [hidden, worked] = [cachesHome(), cachesHome()];
        const path = await hiding(join(hidden, held));

        // When - the night runs its step on the first, then on the second with that program ended
        const first = await nightly(on(hidden, 'dev', path));
        await released();
        working(join(worked, '.cache/tool'));
        const second = await nightly(on(worked));

        // Then - both folders are whole, and the night says what it could tell
        expect([first, second]).toStrictEqual([
            [
                0,
                `Spwn cannot tell whether a program is using ${hidden}/.cache, so it was left whole`,
            ],
            [0, `sleep is using ${worked}/.cache, so it was left whole`],
        ]);
        expect([existsSync(join(hidden, held)), existsSync(join(worked, held))]).toStrictEqual([
            true,
            true,
        ]);
    });

    // invariant: a disk of a Mac takes one folder by many spellings, and a program in it is told by any of them.
    test('a night leaves a folder in use whole, its home asked by another spelling', async () => {
        // Given - a home whose .cache a program holds a file open in, and the other paths to that home
        const home = realpathSync(cachesHome());
        const link = join(home, 'again');
        symlinkSync(home, link);
        holding(join(home, held));
        const others = [
            `${dirname(home)}/${basename(home).toUpperCase()}`,
            `/System/Volumes/Data${home}`,
        ];
        const spelt = [link, ...(process.platform === 'darwin' ? others : [])];

        // When - the night runs its step on each
        const left: unknown[] = [];
        for (const one of spelt) {
            left.push(await nightly(on(one)));
        }

        // Then - each names the program, and the folder is whole
        const kept = /^0,sleep is using \/.*\/\.cache, so it was left whole$/u;
        expect(left.map(String).filter((one) => !kept.test(one))).toStrictEqual([]);
        expect(existsSync(join(home, held))).toBe(true);
    });

    test('on This Mac a free that names no folder is refused with nothing looked at', async () => {
        // Given - This Mac
        const here = on(cachesHome(), mac);

        // When - a free with no folder is asked
        await here.command('storage', 'free');

        // Then - nothing ran on it
        expect(here.ran).toStrictEqual([]);
    });

    test('the programs are said by plain names, each once, three at most', () => {
        // Given - what a look answers for a few programs, one with a name that is no plain text
        const said = [
            'used by Chromium\nused by Chromium\n',
            'used by a\nused by b\n',
            'used by a\nused by b\nused by c\nused by d\n',
            'used by \u001B[31mbad`$(x)\n',
            'used by \n',
            '',
        ].map((output) => usedBy(useOf(output), '.cache'));

        // Then - each is one plain sentence
        expect(said).toStrictEqual([
            'Chromium is using .cache',
            'a and b are using .cache',
            'a, b, c and others are using .cache',
            '31mbad(x) is using .cache',
            'a program is using .cache',
            '',
        ]);
    });
});
