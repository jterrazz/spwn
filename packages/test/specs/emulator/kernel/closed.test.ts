import { integration } from '../kernel.specification.ts';
import { ending, grounded, systems } from './__setup__/grounded.ts';
import { cat, started } from './__setup__/started.ts';

// invariant: a let go of a program's two streams is refused on the emulated kernel: the one case that proves it starts
// a shell, so it runs on the real kernel alone until TIER-R (PLAN-TS amendment 63).
describe('closed', () => {
    test.each(systems)("$name: a let go of a program's two streams is refused", async (at) => {
        // Given - a cat in a session
        const result = await integration.call(async (machines) => {
            const { kernel } = await grounded(at, machines);
            const child = await started(kernel, { ...cat, session: true });

            // When - its starter lets go of its two streams
            const told = await ending(async () => {
                await child.close();
            });
            await kernel.kill(child.pid, 'SIGTERM');
            const exit = await child.exited;
            return { exit, told };
        });

        // Then - it is refused, and the cat still ends by a terminate
        expect(result.value.told).toMatch(
            /^refused: nobody has proven what a let go of a program's two streams/u,
        );
        expect(result.value.exit).toStrictEqual({ signal: 'SIGTERM' });
    });
});
