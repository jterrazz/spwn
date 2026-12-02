import { settled } from '@spwn/emulate';
import { join } from 'node:path';

import { ending, grounded, systems } from './__setup__/grounded.ts';
import { cat, started } from './__setup__/started.ts';

// invariant: a program that says anything on a stream its starter let go is refused at that word, never answered:
// the real kernel ends it by SIGPIPE on Linux and has it exit 1 on macOS, which no case proves yet; and a program that
// would say for ever then ends refused within a bound, never spinning on words nobody reads.
describe('closed', () => {
    afterEach(settled);

    test.each(systems)(
        '$name: a program that says on a stream its starter let go is refused, never answered',
        async (at) => {
            // Given - a cat whose output its starter let go
            const { kernel } = await grounded(at);
            const child = await started(kernel, { ...cat, session: true });
            await child.close();

            // When - it is written a word, which it copies to that output
            await child.write(new TextEncoder().encode('x'));
            const told = await ending(async () => await child.exited);

            // Then - its end is the refusal
            expect(told).toMatch(
                /^refused: nobody has proven what a write to a stream its reader let go answers/u,
            );
        },
    );

    test('a script that says for ever after its starter let go is refused within a bound, never spun', async () => {
        // Given - a program of its own that starts the script, lets go of its output and awaits its end
        const program = join(import.meta.dir, '__fixtures__', 'flooded.ts');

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
