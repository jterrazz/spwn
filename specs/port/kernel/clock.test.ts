import { settled } from '@spwn/emulate';

import { machineOf, processOf } from './__setup__/emulated.ts';

type Kernel = ReturnType<typeof processOf>;

async function drained(next: () => Promise<Uint8Array | undefined>): Promise<string> {
    const chunks: Uint8Array[] = [];
    for (let chunk = await next(); chunk !== undefined; chunk = await next()) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

async function started(kernel: Kernel, program: string, args: readonly string[]) {
    const told = await kernel.spawn({
        args: [...args],
        environment: {},
        program,
        session: true,
        streams: 'piped',
    });
    if (!('value' in told)) {
        throw new Error(`${program} was not started: ${kernel.named(told.errno)}`);
    }
    return told.value;
}

function refusalOf(check: () => void): string {
    try {
        check();
    } catch (error) {
        return error instanceof Error ? error.message : 'no error';
    }
    return 'nothing refused';
}

// invariant: amendment 50: the emulated clock moves only when the machine is quiescent (no emulated process runnable,
// no pipe holding bytes a live reader waits for, no kernel answer pending), then jumps to the earliest timer; the
// quiescence is read from the machine's own state, so a run answers the same on every host.
describe('clock', () => {
    afterEach(settled);

    test.each(['linux', 'darwin'] as const)(
        "%s: a race of a program's streams against a timer is won by the streams when they end first",
        async (system) => {
            // Given - a program that copies its input, handed a line and its end, as the runner races its streams
            const kernel = processOf(machineOf(system));
            const child = await started(kernel, '/bin/cat', []);
            await child.write(new TextEncoder().encode('a line\nanother\n'));
            await child.end();
            const reading = drained(child.output);
            const timer = (async () => {
                await kernel.clock.timer(kernel.clock.now() + 1000);
                return 'timer';
            })();

            // When - the two are raced
            const first = await Promise.race([reading, timer]);

            // Then - the streams won, and no time passed
            expect([first, await child.exited]).toStrictEqual(['a line\nanother\n', { code: 0 }]);
        },
    );

    test.each(['linux', 'darwin'] as const)(
        '%s: a sleeper with no other work wakes at once in virtual time',
        async (system) => {
            // Given - a machine whose one program sleeps thirty seconds
            const kernel = processOf(machineOf(system));
            const before = kernel.clock.now();
            const child = await started(kernel, '/bin/sleep', ['30']);

            // When - its end is awaited
            const exit = await child.exited;

            // Then - it ended well, thirty seconds later on the machine's clock
            expect([exit, kernel.clock.now() - before]).toStrictEqual([{ code: 0 }, 30_000]);
        },
    );

    test.each(['linux', 'darwin'] as const)(
        '%s: two sleepers wake in the order of their times, the same on every host',
        async (system) => {
            // Given - two sleeps of thirty seconds, the second started once a timer of ten seconds fired
            const kernel = processOf(machineOf(system));
            const before = kernel.clock.now();
            const early = await started(kernel, '/bin/sleep', ['30']);
            await kernel.clock.timer(before + 10_000);
            const late = await started(kernel, '/bin/sleep', ['30']);
            const woke: string[] = [];
            const awaited = async (name: string, exited: Promise<unknown>): Promise<void> => {
                await exited;
                woke.push(`${name} at ${String(kernel.clock.now() - before)}`);
            };

            // When - both ends are awaited
            await Promise.all([awaited('late', late.exited), awaited('early', early.exited)]);

            // Then - the early one woke first, each at its own time
            expect(woke).toStrictEqual(['early at 30000', 'late at 40000']);
        },
    );

    // invariant: amendment 53: the one host signal the clock reads is the end of the job queue; host I/O in flight
    // when the machine would jump its time is refused with a sentence, so a proof that mixes real I/O with virtual time
    // fails loudly instead of racing.
    test.each(['linux', 'darwin'] as const)(
        '%s: the time refuses to jump while host I/O the machine was handed is in flight',
        async (system) => {
            // Given - a machine whose one program sleeps, and a host read it was handed, still in flight
            const machine = machineOf(system);
            const kernel = processOf(machine);
            const before = kernel.clock.now();
            const read = Promise.withResolvers<string>();
            const hosted = machine.hosted(read.promise);
            const child = await started(kernel, '/bin/sleep', ['30']);

            // When - the program's end is raced against the read, the read ending once the machine was quiescent
            const raced = Promise.race([child.exited, hosted]);
            await new Promise<void>((resolve) => {
                setImmediate(resolve);
            });
            read.resolve('read');
            const first = await raced;

            // Then - the read won, no time passed, and the jump was refused with its sentence
            expect([first, kernel.clock.now() - before, refusalOf(settled)]).toStrictEqual([
                'read',
                0,
                "a proof ended with 0 world(s) never closed and 1 refusal(s) it never read: the machine's time may not jump while host I/O it was handed is in flight (1): a run mixes real I/O with virtual time",
            ]);
        },
    );
});
