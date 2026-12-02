import { settled } from '@spwn/test/double';

import { grounded, systems } from './__setup__/grounded.ts';
import { sleeper, started } from './__setup__/started.ts';

// invariant: a read of a program's end is a wait of the proof only while the proof does nothing else of the machine: a
// proof that reads it and goes on calling the machine is not waiting on it, so the machine's time does not jump for it.
describe('read', () => {
    afterEach(settled);

    test.each(systems)(
        "$name: a read of a program's end the proof goes on from is no wait, and the time stays",
        async (at) => {
            // Given - a sleep of thirty seconds, its end read and not awaited, then a question to it
            const { kernel, machine } = await grounded(at);
            const child = await started(kernel, { ...sleeper, session: true });
            const start = kernel.clock.now();
            const pending = child.exited;
            await kernel.kill(child.pid, 0);

            // When - the proof hands the machine a wait of the host's own, past the end of the job queue
            await machine.hosted(
                new Promise<void>((resolve) => {
                    setImmediate(resolve);
                }),
            );

            // Then - the time did not jump, and the sleep is still there to be killed
            expect(kernel.clock.now()).toBe(start);
            const killed = await kernel.kill(child.pid, 'SIGKILL');
            const exit = await pending;
            expect({ exit, killed }).toStrictEqual({
                exit: { signal: 'SIGKILL' },
                killed: { value: undefined },
            });
        },
    );
});
