import { realKernel } from '@spwn/core/engine/system';
import type { Stat } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { Life, lived } from '../life.ts';
import { heldOnce } from '../once.ts';
import { renewal, replacedSince, unfitting } from '../renewed.ts';
import { cleared, kept, real, short } from './__setup__/ground.ts';

afterEach(() => {
    cleared();
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

describe('renewed', () => {
    test('a program is replaced once another file lies at its path, and not while none does', async () => {
        // Given - a program at its path, as it was at its start
        const path = join(short(), 'spwn-engine');
        writeFileSync(path, 'first');
        const replaced = await replacedSince(kernel.boot.stat, path);
        const same = await replaced();
        writeFileSync(`${path}.laid`, 'after');

        // When - it is removed, then another is laid at its place
        rmSync(path);
        const gone = await replaced();
        renameSync(`${path}.laid`, path);

        // Then - only the other one counts
        expect([same, gone, await replaced()]).toStrictEqual([false, false, true]);
    });

    test.each<[string, Partial<Record<string, readonly [Stat['kind'], number]>>, boolean, string]>([
        ['whole', {}, true, ''],
        ['still being copied', {}, false, 'macOS cannot verify /Applications/Spwn Next.app'],
        [
            'under a folder others can write',
            { '/Applications': ['folder', 0o777] },
            true,
            'others can write /Applications',
        ],
        [
            'behind a link',
            { '/Applications/Spwn Next.app': ['link', 0o755] },
            true,
            '/Applications/Spwn Next.app is a link',
        ],
    ])('an app %s is fit to open, or says why not', async (_, laid, sealed, why) => {
        // Given - an app on the way to its engine, whose seal holds or not
        const asked: string[] = [];
        const unfit = unfitting(
            {
                boot: {
                    lstat: async (path) => {
                        const [kind, mode] = laid[path] ?? ['folder', 0o775];
                        const told = { dev: 1n, ino: 1n, kind, mode, nlink: 1, size: 1, uid: 0 };
                        return await Promise.resolve({ value: told });
                    },
                },
                self: {
                    executable: '/Applications/Spwn Next.app/Contents/Resources/bin/spwn-engine',
                },
            },
            {
                identifier: async (_context, path) => {
                    await Promise.resolve();
                    asked.push(path);
                    if (!sealed) {
                        throw new Error('a sealed resource is missing or invalid');
                    }
                    return 'sh.spwn.next';
                },
            },
        );

        // When - it is asked why it cannot open
        const said = await unfit(background());

        // Then - it says the cause alone, and only the whole bundle was ever verified
        expect(said).toBe(why);
        expect(asked.filter((path) => path !== '/Applications/Spwn Next.app')).toStrictEqual([]);
    });

    test.each([
        { anew: true, runs: 1, status: renewal },
        { anew: false, runs: 2, status: 0 },
    ])(
        'a restart ends the process for the new program, and runs again here for the same one: $anew',
        async ({ anew, runs, status }) => {
            // Given - an engine held open
            const home = short();
            const state = join(home, '.local', 'state', 'spwn-next');
            const log = kept();
            const life = new Life({
                foreign: async () => await Promise.resolve(''),
                senses: {
                    dial: kernel.dial,
                    executable: '',
                    lstat: kernel.boot.lstat,
                    stat: kernel.boot.stat,
                },
                state,
            });
            const held = heldOnce(() => ({
                ended: Promise.withResolvers<undefined>().promise,
                release: async () => {
                    await Promise.resolve();
                },
            }));
            const process = new Process({
                calls: [],
                grace: 100,
                held,
                home,
                life,
                log,
                state,
                system: real,
            });

            // When - it is asked to restart once it runs, then to quit if it runs again
            let ran = 0;
            const refused = await lived(life, async () => {
                ran += 1;
                const run = process.run(background());
                while (!existsSync(process.socket())) {
                    await Bun.sleep(5);
                }
                life.end(ran === 1, ran === 1 && anew);
                life.answered();
                return await run;
            });

            // Then - it ran as often as it was to, and ends with the status its app reads
            expect([refused, ran, life.status()]).toStrictEqual([undefined, runs, status]);
        },
    );
});
