import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { withheld } from '@spwn/core/kernel/confirmation/confirmation';
import { settled } from '@spwn/test/double';
import { closeSync, existsSync, openSync } from 'node:fs';
import { join } from 'node:path';

import { storage } from '../../../extension.ts';
import { plan } from '../../../internal/application/disk.ts';
import { leftWhole, usedBy, useOf } from '../../../internal/domain/using.ts';
import { laid, mac } from '../__setup__/homes.ts';
import { context } from '../__setup__/said.ts';
import { cachesHome, shellOf, unlocked } from '../__setup__/shell.adapter.ts';

const held = '.cache/tool/a';
const holders: Bun.Subprocess[] = [];

// value: a program of the proof, `sleep`, that holds a file of the home open until the proof ends it.
function holding(home: string): Bun.Subprocess {
    const file = openSync(join(home, held), 'r');
    const holder = Bun.spawn(['sleep', '600'], { stdin: file, stdout: 'ignore' });
    closeSync(file);
    holders.push(holder);
    return holder;
}

async function ended(): Promise<void> {
    for (const holder of holders.splice(0)) {
        holder.kill();
        await holder.exited;
    }
}

function on(home: string, name = 'dev', path?: string): Machine {
    return newMachine(name, storage(), 'linux').on(shellOf(home, undefined, path));
}

// value: a folder of programs that answer nothing and end well, in the place of the ones a look asks.
function blinded(): string {
    const folder = laid({});
    for (const name of ['ls', 'perl']) {
        Bun.spawnSync(['sh', '-c', `printf '#!/bin/sh\\n' > "$1" && chmod 700 "$1"`, 'sh', join(folder, name)]);
    }
    return `${folder}:/usr/bin:/bin`;
}

// value: the last step of the plan of a night on that machine, the one of `.cache`, and what it said it left.
async function nightly(machine: Machine): Promise<readonly [number, string | undefined]> {
    const steps = await plan(withheld(context), machine, { free: 9000 });
    const ran = await machine.run(context, ...(steps.at(-1)?.run() ?? []));
    return [ran.exit, leftWhole(ran.output)];
}

async function asked(machine: Machine): Promise<string> {
    const [, , refused] = await machine.command('storage', 'free', '--on', 'dev');
    return refused.split('every program of the user shares .cache').at(-1) ?? '';
}

afterEach(async () => {
    await ended();
    unlocked();
});

describe('used', () => {
    afterEach(settled);

    test('a question names the program that uses a folder, and the yes still empties it', async () => {
        // Given - a home whose .cache a program holds a file open in
        const home = cachesHome();
        holding(home);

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
        holding(home);

        // When - the night runs its step, then runs it again once the program ended
        const first = await nightly(on(home));
        const kept = existsSync(join(home, held));
        await ended();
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
