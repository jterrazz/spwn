import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const program = fileURLToPath(new URL('__setup__/asked.ts', import.meta.url));

// value: names a person may give, each written as a command of the program is.
const names = ['spwn', 'spwn mini', 'spwn machines list'];

describe('names', () => {
    // invariant: the program names itself in the words it declares, never in a name a person gave: a machine named
    // `spwn mini` is asked about by that name, whatever the channel and however it is printed.
    test.each(['next', 'release'])(
        'testAQuestionKeepsTheNameAPersonGave: a program built as %s, as text and as data',
        (channel) => {
            // Given - the calls that ask before they act, in a program of that channel
            const words = [process.execPath, '--define', `SPWN_CHANNEL:"${channel}"`, program];

            // When - each is asked about each name with no word
            const run = Bun.spawnSync([...words, ...names]);

            // Then - every question names it as it was given, in both
            const kept = names.flatMap((name) =>
                Array.from({ length: 3 }, () => [name, true, true]),
            );
            expect(run.stdout.toString()).toBe(JSON.stringify(kept));
        },
    );
});
