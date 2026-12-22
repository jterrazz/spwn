import { newMachine, withheld } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { storage } from '../../../extension.ts';
import { plan } from '../../../internal/application/disk.ts';
import { leftWhole, usedBy, useOf } from '../../../internal/domain/using.ts';
import { mac } from '../__setup__/homes.ts';
import { context } from '../__setup__/said.ts';
import {
    blinded,
    cachesHome,
    hiding,
    holding,
    meanwhile,
    released,
    shellOf,
    unlocked,
    working,
} from '../__setup__/shell.adapter.ts';

const held = '.cache/tool/a';

// value: a program that opens the file and ends by itself soon after the proof.
const opens = 'sleep 5 < "$2/tool/a" > /dev/null 2>&1 &';

function on(home: string, name = 'dev', path?: string): Machine {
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
    return answered[2].split('every program of the user shares .cache').at(-1) ?? '';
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
        const blind = on(home, 'dev', blinded());

        // When - it is asked by day, then the night runs its step
        const question = await asked(blind);
        const left = await nightly(blind);

        // Then - both say that it is not known, and the folder is whole
        expect(question).toBe(
            '; Spwn cannot tell whether a program is using Library/Developer/Xcode/DerivedData, .npm/_cacache, .cache',
        );
        expect([left, existsSync(join(home, held))]).toStrictEqual([
            [0, `Spwn cannot tell whether a program is using ${home}/.cache, so it was left whole`],
            true,
        ]);
    });

    test('a program that hides its open files, or works in the folder with none open, is never read as nobody', async () => {
        // Given - a home whose .cache a program hides that it uses, and one a program works in
        const [hidden, worked] = [cachesHome(), cachesHome()];
        await hiding(join(hidden, held));

        // When - the night runs its step on the first, then on the second with that program ended
        const first = await nightly(on(hidden));
        await released();
        working(join(worked, '.cache/tool'));
        const second = await nightly(on(worked));

        // Then - both folders are whole, and the night says what it could tell
        expect([first, second]).toStrictEqual([
            [0, `Spwn cannot tell whether a program is using ${hidden}/.cache, so it was left whole`],
            [0, `sleep is using ${worked}/.cache, so it was left whole`],
        ]);
        expect([existsSync(join(hidden, held)), existsSync(join(worked, held))]).toStrictEqual([
            true,
            true,
        ]);
    });

    test('a program that opens the folder after the look keeps its files, whatever it does meanwhile', async () => {
        // Given - homes where a program comes in once the look said nobody
        const [came, remade, fresh] = [cachesHome(), cachesHome(), cachesHome()];

        // When - it opens a file, opens one and makes the folder again, or only makes the folder again
        const again = 'mkdir "$2" && echo new > "$2/new"';
        const ran = [
            await nightly(on(came, 'dev', meanwhile(opens))),
            await nightly(on(remade, 'dev', meanwhile(opens, again))),
            await nightly(on(fresh, 'dev', meanwhile('', again))),
        ];

        // Then - the first has its folder back, the second keeps both, and the third keeps what it made
        const aside = readdirSync(remade).find((name) => name.startsWith('.spwn-emptying-')) ?? '';
        expect(ran).toStrictEqual([
            [0, `sleep is using ${came}/.cache, so it was left whole`],
            [5, undefined],
            [0, undefined],
        ]);
        expect(
            [
                join(came, held),
                join(remade, aside, 'tool/a'),
                join(remade, '.cache/new'),
                join(fresh, '.cache/new'),
                join(fresh, held),
            ].map((at) => existsSync(at)),
        ).toStrictEqual([true, true, true, true, false]);
        expect(readdirSync(came).filter((name) => name.startsWith('.spwn-'))).toStrictEqual([]);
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
