import { background } from '../../../../../kernel/confirmation/context.ts';
import { because } from '../../../../../kernel/confirmation/reason.ts';
import { realKernel } from '../../../composition.ts';
import type { Child, Described, Kernel } from '../../../contract/kernel.ts';
import { counted } from '../../../internal/application/counted.ts';
import { Runner } from '../../../internal/application/runner.ts';
import { Counts } from '../../../internal/domain/counts.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';

const tart: Described = {
    born: 0n,
    dev: 1n,
    ino: 1n,
    kind: 'file',
    mode: 0o755,
    mtime: 0,
    nlink: 1,
    rdev: 0n,
    size: 1,
    uid: 0,
};

const quiet = Promise.resolve<Uint8Array | undefined>(undefined);

const child: Child = {
    close: async () => {
        await Promise.resolve();
    },
    end: async () => {
        await Promise.resolve();
    },
    errors: async () => await quiet,
    exited: Promise.resolve({ code: 0 }),
    output: async () => await quiet,
    pid: 7,
    write: async (bytes) => await Promise.resolve({ value: bytes.length }),
};

// value: the three verbs that are counted, over a kernel that starts any program but `absent`, whose timers are due at
// once, and whose files take three bytes at a time and refuse descriptor 9.
function counting() {
    const counts = new Counts();
    const real = realKernel(ending);
    const under: Kernel = {
        ...real,
        boot: {
            ...real.boot,
            stat: async () => await Promise.resolve({ value: tart }),
            write: async (fd: number, bytes: Uint8Array) =>
                await Promise.resolve(
                    fd === 9 ? { errno: 5 } : { value: Math.min(3, bytes.length) },
                ),
        },
        clock: {
            monotonic: () => 0,
            now: () => 0,
            timer: async () => {
                await Promise.resolve();
            },
        },
        kill: async () => await Promise.resolve({ value: undefined }),
        named: String,
        spawn: async (spawn) =>
            await Promise.resolve(
                spawn.program.endsWith('/absent') ? { errno: 2 } : { value: child },
            ),
    };
    return { counts, kernel: counted(under, counts) };
}

describe('counted', () => {
    test('a program is counted once it started, under the reason of its context and its last name, never its words', async () => {
        // Given - a job that runs a program with a secret in its words and in its environment, then one with no reason
        const { counts, kernel } = counting();
        const runner = new Runner(kernel);
        const command = {
            args: ['--token', 'hunter2'],
            env: ['TOKEN=hunter2'],
            program: '/opt/private/tart',
        };

        // When - the job runs it twice, and the engine once
        const job = because(background(), 'activity.sample');
        await runner.run(job, command);
        await runner.run(job, command);
        await runner.run(background(), command);

        // Then - each start is under its reason, and no word of the command is in the counts
        expect(counts.read().programs).toStrictEqual({
            'activity.sample tart': 2,
            'engine tart': 1,
        });
        expect(JSON.stringify(counts.read())).not.toMatch(/hunter2|private|token/iu);
    });

    test('a program that never started is not counted', async () => {
        // Given - a program the kernel refuses
        const { counts, kernel } = counting();
        const refused = await kernel.spawn({
            args: [],
            environment: {},
            program: '/bin/absent',
            session: true,
            streams: 'piped',
        });

        // Then - the refusal is answered as it is, and nothing is counted
        expect([refused, counts.read().programs]).toStrictEqual([{ errno: 2 }, {}]);
    });

    test('a timer is counted when it wakes the process, never when it was cut before', async () => {
        // Given - two beats and one wait cut before it was due
        const { counts, kernel } = counting();
        await kernel.clock.timer(1, undefined, 'beat');
        await kernel.clock.timer(2, undefined, 'beat');
        await kernel.clock.timer(3);
        await kernel.clock.timer(4, AbortSignal.abort(), 'beat');

        // Then - the beats that woke it are under their reason, the other under the engine
        expect(counts.read().wakeups).toStrictEqual({ beat: 2, engine: 1 });
    });

    test('the bytes a file took are counted, never those refused', async () => {
        // Given - a write taken in part, one taken whole, and one refused
        const { counts, kernel } = counting();
        await kernel.boot.write(4, new Uint8Array(5), 0, 'files');
        await kernel.boot.write(4, new Uint8Array(2), 3, 'files');
        await kernel.boot.write(9, new Uint8Array(8), 0, 'files');

        // Then - the count is what the file took
        expect(counts.read().bytes).toStrictEqual({ files: 5 });
    });
});
