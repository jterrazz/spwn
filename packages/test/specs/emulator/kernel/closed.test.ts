import { settled } from '@spwn/test/double';

import { ending, grounded, systems } from './__setup__/grounded.ts';
import { cat, started } from './__setup__/started.ts';

// invariant: a let go of a program's two streams is refused on the emulated kernel: the one case that proves it starts
// a shell, so it runs on the real kernel alone until TIER-R (PLAN-TS amendment 63).
describe('closed', () => {
    afterEach(settled);

    test.each(systems)("$name: a let go of a program's two streams is refused", async (at) => {
        // Given - a cat in a session
        const { kernel } = await grounded(at);
        const child = await started(kernel, { ...cat, session: true });

        // When - its starter lets go of its two streams
        const told = await ending(async () => {
            await child.close();
        });

        // Then - it is refused, and the cat still ends by a terminate
        expect(told).toMatch(
            /^refused: nobody has proven what a let go of a program's two streams/u,
        );
        await kernel.kill(child.pid, 'SIGTERM');
        const exit = await child.exited;
        expect(exit).toStrictEqual({ signal: 'SIGTERM' });
    });
});
