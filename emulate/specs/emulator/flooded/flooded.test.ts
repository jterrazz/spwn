import { join } from 'node:path';

// invariant: a script that says for ever, once its starter let go of its output, is refused at its next word and ends,
// never spinning: a spin would hold the job queue, where no test timer could fire, so the proof runs it in a program
// of its own under a host bound, and a hang ends that program instead of the suite.
describe('flooded', () => {
    test('a script that says for ever after its starter let go is refused within a bound, never spun', async () => {
        // Given - a program of its own that starts the script, lets go of its output and awaits its end
        const program = join(import.meta.dir, '__fixtures__/flooded.ts');

        // When - it runs under a bound of ten seconds
        const run = Bun.spawn([process.execPath, program], {
            stderr: 'ignore',
            stdout: 'ignore',
            timeout: 10_000,
        });
        const code = await run.exited;

        // Then - it ended within the bound, by the refusal
        expect({ code, signal: run.signalCode }).toStrictEqual({ code: 0, signal: null });
    }, 20_000);
});
