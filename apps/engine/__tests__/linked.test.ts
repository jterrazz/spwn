import { realKernel } from '@spwn/core/engine/system';
import { linksOf } from '@spwn/core/kernel/configuration/place';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { One } from '../guarded.ts';
import { Life } from '../life.ts';
import type { Senses } from '../life.ts';
import { cleared, grounded, short } from './__setup__/ground.ts';

afterEach(() => {
    cleared();
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

function senses(executable: string): Senses {
    return { dial: kernel.dial, executable, lstat: kernel.boot.lstat, stat: kernel.boot.stat };
}

describe('linked', () => {
    // invariant: the app starts again the engine of its bundle alone, and only the one it holds.
    test('an engine comes back when it is held open from the bundle of the app, and its own link is found where the install puts it', async () => {
        // Given - the program of a bundle and its link in the folder of the install, and a program of no bundle
        const ground = await grounded();
        const home = short();
        const bin = join(home, 'Spwn Next.app', 'Contents', 'Resources', 'bin');
        const links = linksOf(home);
        mkdirSync(bin, { recursive: true });
        mkdirSync(links, { recursive: true });
        writeFileSync(join(bin, 'spwn'), '', { mode: 0o755 });
        symlinkSync(join(bin, 'spwn'), join(links, 'spwn-next'));
        const life = (executable: string): Life =>
            new Life({
                foreign: async () => await Promise.resolve(''),
                links,
                senses: senses(executable),
                state: home,
            });
        const [bundled, bare] = [life(join(bin, 'spwn-engine')), life('/bin/sh')];
        const before = bundled.comesBack();

        // When - each holds its engine, and is asked where its link is
        for (const one of [bundled, bare]) {
            one.hold({
                ask: () => {},
                folder: ground.folder,
                one: new One(),
                wait: async () => {},
            });
        }
        const linked = await Promise.all([bundled.linked(), bare.linked()]);

        // Then - the one of the bundle comes back once held, and it alone finds its own link
        expect([before, bundled.comesBack(), bare.comesBack()]).toStrictEqual([false, true, false]);
        expect(linked).toStrictEqual([links, '']);
    });
});
