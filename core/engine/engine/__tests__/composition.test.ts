import { fileURLToPath } from 'node:url';

const told = fileURLToPath(new URL('__fixtures__/told.ts', import.meta.url));

describe('composition', () => {
    test('the program reads its home from the environment, and the adapter answers nothing else', () => {
        // Given - a process run with a home and other variables a program could be steered by
        const run = Bun.spawnSync([process.execPath, told], {
            env: { HOME: '/tmp/home', SPWN_SYSTEM: 'emulated', XDG_STATE_HOME: '/tmp/elsewhere' },
        });

        // Then - the composition exports its calls, its composition, its channels and guards, the doors of a Mac, the root seam, and the home read as given
        expect([run.exitCode, JSON.parse(run.stdout.toString())]).toStrictEqual([
            0,
            {
                exported: [
                    'calls',
                    'channels',
                    'compose',
                    'forgetRoot',
                    'guards',
                    'home',
                    'loginOf',
                    'over',
                    'rootOnThisMac',
                    'rooted',
                    'sheetOf',
                ],
                home: '/tmp/home',
            },
        ]);
    });
});
