import { fileURLToPath } from 'node:url';

const told = fileURLToPath(new URL('__fixtures__/told.ts', import.meta.url));

describe('composition', () => {
    test('the program reads its home from the environment, and the adapter answers nothing else', () => {
        // Given - a process run with a home and other variables a program could be steered by
        const run = Bun.spawnSync([process.execPath, told], {
            env: { HOME: '/tmp/home', SPWN_SYSTEM: 'emulated', XDG_STATE_HOME: '/tmp/elsewhere' },
        });

        // Then - the adapter exports the home alone, and reads it as it was given
        expect([run.exitCode, JSON.parse(run.stdout.toString())]).toStrictEqual([
            0,
            { exported: ['home'], home: '/tmp/home' },
        ]);
    });
});
