import { integration } from '../kernel.specification.ts';
import { grounded, systems } from './__setup__/grounded.ts';
import { sleeper, started } from './__setup__/started.ts';

// invariant: a read of a program's end is a wait of the proof only while the proof does nothing else of the machine: a
// proof that reads it and goes on calling the machine is not waiting on it, so the machine's time does not jump for it.
describe('read', () => {
    test.each(systems)(
        "$name: a read of a program's end the proof goes on from is no wait, and the time stays",
        async (at) => {
            // Given - a sleep of thirty seconds, its end read and not awaited, then a question to it
            const result = await integration.call(async (machines) => {
                const { kernel, machine } = await grounded(at, machines);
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
                const now = kernel.clock.now();
                const killed = await kernel.kill(child.pid, 'SIGKILL');
                const exit = await pending;
                return { exit, killed, now, start };
            });

            // Then - the time did not jump, and the sleep is still there to be killed
            expect(result.value.now).toBe(result.value.start);
            expect({ exit: result.value.exit, killed: result.value.killed }).toStrictEqual({
                exit: { signal: 'SIGKILL' },
                killed: { value: undefined },
            });
        },
    );
});
