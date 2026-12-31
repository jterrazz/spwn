import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, realpathSync, symlinkSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { mac } from '../../../__tests__/storage/homes.ts';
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
import { usedBy, useOf } from '../../../internal/domain/using.ts';

const held = '.cache/tool/a';
// value: the free of that folder alone.
const cache = ['--folder', '.cache'] as const;
const unknown = '; Spwn cannot tell whether a program is using .cache';

function on(home: string, name = 'dev', path = alone()): Machine {
    return newMachine(name, storage(), 'linux').on(shellOf(home, undefined, path));
}

async function asked(machine: Machine, ...more: readonly string[]): Promise<string> {
    const answered = await machine.command('storage', 'free', '--on', 'dev', ...more);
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

    test('a look that shows nothing is never read as nothing open: a question says it', async () => {
        // Given - a home on a machine whose tools show no open file at all
        const home = cachesHome();
        const path = blinded();
        const blind = on(home, 'dev', path);

        // When - the free is asked
        const question = await asked(blind);

        // Then - it says that it is not known, each folder looked at again where a second look may tell
        expect(toldBy(path)).toStrictEqual(looks(3));
        expect(question).toBe(
            '; Spwn cannot tell whether a program is using Library/Developer/Xcode/DerivedData, .npm/_cacache, .cache',
        );
    });

    test('a look whose listing was cut, or that is not told who the user is, is never read as nobody', async () => {
        // Given - a home nobody uses, on machines where one tool of the look ends short
        const home = cachesHome();

        // When - the free is asked on each
        const said: string[] = [];
        for (const path of cut()) {
            said.push(await asked(on(home, 'dev', path), ...cache));
        }

        // Then - each says that it cannot tell
        expect(said).toStrictEqual([unknown, unknown, unknown]);
    });

    test('a program that hides its open files, or works in the folder with none open, is never read as nobody', async () => {
        // Given - a home whose .cache a program hides that it uses, and one a program works in
        const [hidden, worked] = [cachesHome(), cachesHome()];
        const path = await hiding(join(hidden, held));

        // When - the free is asked on the first, then on the second with that program ended
        const first = await asked(on(hidden, 'dev', path), ...cache);
        await released();
        working(join(worked, '.cache/tool'));
        const second = await asked(on(worked), ...cache);

        // Then - each says what it could tell
        expect([first, second]).toStrictEqual([
            unknown,
            '; sleep is using .cache',
        ]);
    });

    // invariant: a disk of a Mac takes one folder by many spellings, and a program in it is told by any of them.
    test('a folder in use is told, its home asked by another spelling', async () => {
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

        // When - the free is asked by each
        const said = new Set<string>();
        for (const one of spelt) {
            said.add(await asked(on(one), ...cache));
        }

        // Then - each names the program
        expect(said).toStrictEqual(new Set(['; sleep is using .cache']));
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
