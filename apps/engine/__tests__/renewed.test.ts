import { realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Process } from '../engine.ts';
import { heldOnce, Life, lived } from '../life.ts';
import { renewal, replacedSince } from '../renewed.ts';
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
