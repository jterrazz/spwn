import { background } from '../../../../../kernel/confirmation/context.ts';
import { realKernel } from '../../../composition.ts';
import type { Kernel } from '../../../contract/kernel.ts';
import type { Ran } from '../../../contract/local.ts';
import { Chosen } from '../../../internal/application/chosen.ts';
import { Runner } from '../../../internal/application/runner.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';

const program = '/bin/sh';

const encoder = new TextEncoder();

async function nothing(): Promise<undefined> {
    await Promise.resolve();
    return undefined;
}

// value: the chunks of one stream, read in turn, then its end.
function streamOf(chunks: readonly Uint8Array[]): () => Promise<Uint8Array | undefined> {
    const left = [...chunks];
    return async () => await Promise.resolve(left.shift());
}

// value: a kernel whose one program is found, says the chunks given on its output and on its errors, then exits 0: the
// real kernel's own verbs, but a start that answers its streams and its end at once, so no process runs.
function saying(output: readonly Uint8Array[], errors: readonly Uint8Array[]): Kernel {
    const base = realKernel(ending);
    return {
        ...base,
        boot: {
            ...base.boot,
            stat: async () =>
                await Promise.resolve({
                    value: {
                        born: 0n,
                        dev: 0n,
                        ino: 0n,
                        kind: 'file',
                        mode: 0o755,
                        mtime: 0,
                        nlink: 1,
                        rdev: 0n,
                        size: 0,
                        uid: 0,
                    } as const,
                }),
        },
        spawn: async () =>
            await Promise.resolve({
                value: {
                    close: nothing,
                    end: nothing,
                    errors: streamOf(errors),
                    exited: Promise.resolve({ code: 0 }),
                    output: streamOf(output),
                    pid: 4242,
                    write: async () => await Promise.resolve({ value: 0 }),
                },
            }),
    };
}

// value: the kernel above, its program speaking once then going on until it is ended, or ending by itself once it spoke
// when `lasts` is no; its clock stands at 1000, and a timer is passed at once when `passes` says so, else when let go.
// The last timer of a run is the runner's own, of a second for the streams to end.
function timing(lasts: boolean, passes: (at: number) => boolean) {
    const ended = Promise.withResolvers<undefined>();
    const timers: number[] = [];
    if (!lasts) {
        ended.resolve(undefined);
    }
    const base = saying([], []);
    const left = [encoder.encode('code\n')];
    const exited = async () => {
        await ended.promise;
        return { code: 0 };
    };
    const kernel: Kernel = {
        ...base,
        clock: {
            ...base.clock,
            now: () => 1000,
            timer: async (at, cancelled) => {
                timers.push(at);
                if (!passes(at) && cancelled?.aborted === false) {
                    const { promise, resolve } = Promise.withResolvers<undefined>();
                    cancelled.addEventListener('abort', () => {
                        resolve(undefined);
                    });
                    await promise;
                }
            },
        },
        spawn: async () =>
            await Promise.resolve({
                value: {
                    close: nothing,
                    end: nothing,
                    errors: streamOf([]),
                    exited: exited(),
                    output: async () => {
                        if (left.length === 0) {
                            await ended.promise;
                        }
                        return left.shift();
                    },
                    pid: 4242,
                    write: async () => await Promise.resolve({ value: 0 }),
                },
            }),
    };
    return {
        end: () => {
            ended.resolve(undefined);
        },
        kernel,
        timers,
    };
}

// value: a letter of two bytes, cut between two chunks.
const letter = encoder.encode('é');

// invariant: what a program says on its output is told to its command's `heard` as each chunk is read, decoded, a
// letter cut between two chunks told once whole; its errors are never told; a `heard` that throws is passed over, and
// the run still answers what was said, whole.
describe('heard', () => {
    test('a program’s output is told chunk by chunk as it is read, a letter cut between chunks told whole, its errors never', async () => {
        // Given - a program that says a line, a percent, a letter cut in two, then a percent, and a line of errors
        const output = [
            encoder.encode('pulling disk (3.1 GB compressed)...\n'),
            encoder.encode('4%\n'),
            letter.slice(0, 1),
            letter.slice(1),
            encoder.encode('11%\n'),
        ];
        const heard: string[] = [];

        // When - it is run with a command that hears its output
        const ran = await new Runner(saying(output, [encoder.encode('a warning\n')])).run(
            background(),
            {
                heard: (said) => {
                    heard.push(said);
                },
                program,
            },
        );

        // Then - each chunk was told as read, the letter once whole; the answer holds both streams whole
        expect([heard, ran]).toStrictEqual([
            ['pulling disk (3.1 GB compressed)...\n', '4%\n', 'é', '11%\n'],
            {
                errors: 'a warning\n',
                exit: 0,
                output: 'pulling disk (3.1 GB compressed)...\n4%\né11%\n',
            } satisfies Ran,
        ]);
    });

    test('a hearer that throws is passed over, and the run answers what was said', async () => {
        // Given - a program that says two lines, heard by a hearer that throws
        const output = [encoder.encode('1%\n'), encoder.encode('2%\n')];

        // When - it is run
        const ran = await new Runner(saying(output, [])).run(background(), {
            heard: () => {
                throw new Error('the hearer broke');
            },
            program,
        });

        // Then - it answers its output whole
        expect(ran.output).toBe('1%\n2%\n');
    });

    // invariant: a command may ask to be told both, for a program that says on its errors what a person must read.
    test('a command that listens to both hears its program’s output and its errors, each as it is read', async () => {
        // Given - a program that speaks on both
        const told: string[] = [];

        // When - it is run with a command that overhears it
        await new Runner(saying([encoder.encode('out\n')], [encoder.encode('error\n')])).run(
            background(),
            {
                overheard: {
                    hear: (said) => {
                        told.push(said);
                        return;
                    },
                    spent: () => undefined,
                    within: 60_000,
                },
                program,
            },
        );

        // Then - both were told
        expect(told.toSorted()).toStrictEqual(['error\n', 'out\n']);
    });

    // invariant: how long a program may go on is its hearer's word, counted by the clock of the kernel that runs it.
    test('the hearer is told its program went on too long, counted from the piece it last bounded', async () => {
        // Given - a program that speaks then waits for ever, on a clock where nine hundred pass
        const { end, kernel, timers } = timing(true, (at) => at === 1900);
        const told: string[] = [];

        // When - it is heard for sixty thousand, then nine hundred from what it said
        await new Runner(kernel).run(background(), {
            overheard: {
                hear: (said) => {
                    told.push(said);
                    return 900;
                },
                spent: () => {
                    told.push('spent');
                    end();
                },
                within: 60_000,
            },
            program,
        });

        // Then - the first bound was let go for the second, which alone was told as passed
        expect([told, timers]).toStrictEqual([
            ['code\n', 'spent'],
            [61_000, 1900, 2000],
        ]);
    });

    test('a program that ends in time leaves no wait behind it, and its hearer is told nothing more', async () => {
        // Given - a program that speaks and ends, on a clock where no time passes
        const { kernel, timers } = timing(false, () => false);
        const told: string[] = [];

        // When - it is heard for sixty thousand
        await new Runner(kernel).run(background(), {
            overheard: {
                hear: (said) => {
                    told.push(said);
                    return;
                },
                spent: () => {
                    told.push('spent');
                },
                within: 60_000,
            },
            program,
        });

        // Then - the run answered though neither that wait nor the runner's own passed
        expect([told, timers]).toStrictEqual([['code\n'], [61_000, 2000]]);
    });

    test('the number of a run is told once it is started, before anything it says', async () => {
        // Given - a program that says one line
        const told: string[] = [];

        // When - it is run with a command that is told its number and hears its output
        await new Runner(saying([encoder.encode('1%\n')], [])).run(background(), {
            heard: (said) => {
                told.push(said);
            },
            program,
            started: (pid) => {
                told.push(String(pid));
            },
        });

        // Then - its number came first
        expect(told).toStrictEqual(['4242', '1%\n']);
    });

    // invariant: a program whose output is no text, an object of git, is answered the bytes it said when its command
    // asks for them, and a command that does not ask is answered its text alone.
    test('a signal to what a program started goes to the group it leads, however the runner is held', async () => {
        // Given - a kernel that writes down each signal
        const sent: [number, unknown][] = [];
        const runner = new Runner({
            ...saying([], []),
            kill: async (pid, signal) => {
                sent.push([pid, signal]);
                return await Promise.resolve({ value: undefined });
            },
        });

        // When - a leader is told to end by the runner, and by the one that chooses its git
        await runner.signalled(4242, 'SIGTERM');
        await new Chosen(runner).signalled(4242, 'SIGKILL');

        // Then - each signal went to the group of that number
        expect(sent).toStrictEqual([
            [-4242, 'SIGTERM'],
            [-4242, 'SIGKILL'],
        ]);
    });

    test('a program’s output is kept as the bytes it said when its command asks for them', async () => {
        // Given - a program that says bytes no text holds, in two chunks
        const output = [Uint8Array.from([0xff, 0x00]), Uint8Array.from([0x41, 0x80])];

        // When - it is run asking for its bytes, then without
        const [asked, unasked] = [
            await new Runner(saying(output, [])).run(background(), { bytes: true, program }),
            await new Runner(saying(output, [])).run(background(), { program }),
        ];

        // Then - the first holds the four bytes as said, the second none
        expect([asked.bytes, 'bytes' in unasked]).toStrictEqual([
            Uint8Array.from([0xff, 0x00, 0x41, 0x80]),
            false,
        ]);
    });
});
