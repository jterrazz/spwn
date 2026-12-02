import { settled } from '@spwn/emulate';

import { ending, grounded, systems } from './__setup__/grounded.ts';
import { cat, started } from './__setup__/started.ts';

// invariant: a program that says anything on a stream its starter let go is refused at that word, never answered:
// the real kernel ends it by SIGPIPE on Linux and has it exit 1 on macOS, which no case proves; a flood that would say
// for ever after it is the proof of `flooded/`, run under a host bound.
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
});
