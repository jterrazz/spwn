import { fileURLToPath } from 'node:url';

const entry = fileURLToPath(new URL('../engine.bin.ts', import.meta.url));

describe('engine.bin', () => {
    test('with no home the engine has no place to answer on, says so with its repair, and ends', () => {
        // Given - the entry of the engine, run by the Bun that runs this test, with an empty environment
        const run = Bun.spawnSync([process.execPath, entry], { env: {}, stdin: 'ignore' });

        // Then - it is unplaced, said with its repair, and it exits as a failure, having written nothing on stdout
        expect([run.exitCode, run.stdout.toString(), run.stderr.toString()]).toStrictEqual([
            1,
            '',
            "the engine has no place to answer on: \n  repair: set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again\n",
        ]);
    });
});
