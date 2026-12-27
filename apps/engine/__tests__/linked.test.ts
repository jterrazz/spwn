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

    // invariant: a link that leads nowhere holds the name as a file does, and the program's own never counts.
    test('what another left at the place of the link is found, a broken link too, and never the link of this program', async () => {
        // Given - a program of a bundle, and four places: free, its own link, another file, and a link to nothing
        const home = short();
        const bin = join(home, 'Spwn Next.app', 'Contents', 'Resources', 'bin');
        const places = ['free', 'own', 'other', 'broken'].map((name) => join(home, name));
        for (const folder of [bin, ...places]) {
            mkdirSync(folder, { recursive: true });
        }
        const [, own = '', other = '', broken = ''] = places;
        writeFileSync(join(bin, 'spwn'), '', { mode: 0o755 });
        symlinkSync(join(bin, 'spwn'), join(own, 'spwn-next'));
        writeFileSync(join(other, 'spwn-next'), 'mine');
        symlinkSync(join(home, 'gone'), join(broken, 'spwn-next'));

        // When - each is asked what stands there
        const taken = await Promise.all(
            places.map(
                async (links) =>
                    await new Life({
                        foreign: async () => await Promise.resolve(''),
                        links,
                        senses: senses(join(bin, 'spwn-engine')),
                        state: home,
                    }).taken(),
            ),
        );

        // Then - only what is not of this program
        expect(taken).toStrictEqual(['', '', join(other, 'spwn-next'), join(broken, 'spwn-next')]);
    });
});
