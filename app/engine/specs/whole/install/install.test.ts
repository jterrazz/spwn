import { realKernel } from '@spwn/core/engine/system';
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, short } from '../../../__tests__/__setup__/ground.ts';
import { Life } from '../../../life.ts';
import { commandLine } from '../../../linked.ts';

afterEach(() => {
    cleared();
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: a program of the proof that someone may run, at that path.
function program(path: string): void {
    writeFileSync(path, '#!/bin/sh\n');
    chmodSync(path, 0o755);
}

// value: the life of an engine of the proof that runs from that file.
function running(executable: string, state: string): Life {
    return new Life({
        foreign: async () => await Promise.resolve(''),
        senses: { dial: kernel.dial, executable, lstat: kernel.boot.lstat, stat: kernel.boot.stat },
        state,
    });
}

describe('install', () => {
    // invariant: the doctor judges as its own every program of its install, the engine and the command line its install
    // puts beside it, each known by its device and inode; another file named like Spwn first on PATH is still named
    // (plan amendment 124 (a)).
    test('the command line installed beside the engine is its own as the engine is, and another file of the same name first on the PATH is not', async () => {
        // Given - an install of the engine and its command line, a link to it, a copy of it, and another install
        const home = short();
        const install = join(home, 'install');
        const linked = join(home, 'linked');
        const copied = join(home, 'copied');
        const elsewhere = join(home, 'elsewhere');
        for (const folder of [install, linked, copied, elsewhere]) {
            mkdirSync(folder);
        }
        program(join(install, 'engine'));
        program(join(install, commandLine));
        program(join(copied, 'spwn-next'));
        program(join(elsewhere, commandLine));
        symlinkSync(join(install, commandLine), join(linked, 'spwn-next'));

        // When - the installed engine looks for its name through the link, then the copy; the other through the link
        const found = await Promise.all([
            running(join(install, 'engine'), home).first('spwn-next', [linked]),
            running(join(install, 'engine'), home).first('spwn-next', [copied, linked]),
            running(join(elsewhere, 'engine'), home).first('spwn-next', [linked]),
        ]);

        // Then - the command line of its install is its own, the copy is named as another, and another install's is not
        expect(found).toStrictEqual([
            { own: true, path: join(linked, 'spwn-next') },
            { own: false, path: join(copied, 'spwn-next') },
            { own: false, path: join(linked, 'spwn-next') },
        ]);
    });
});
