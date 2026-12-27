import { UnstartedError } from '@spwn/core/engine/system/contract';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';
import { imageFiles, imagePath } from '@spwn/core/machine/machinefile/contract/machinefile';

import { logging } from '../answering.ts';
import { timing } from '../spent.ts';
import { leaked, settled } from './__setup__/specimens.ts';

// value: a log that keeps each line it is handed, and a clock that says the next of the times it is told on each
// reading, the last one again once they are spent.
function recorded(times: readonly number[]): {
    readonly lines: string[];
    readonly log: { readonly write: (line: string) => void };
    readonly now: () => number;
} {
    const lines: string[] = [];
    let at = 0;
    return {
        lines,
        log: {
            write: (line) => {
                lines.push(line);
            },
        },
        now: () => {
            const time = times[Math.min(at, times.length - 1)] ?? 0;
            at += 1;
            return time;
        },
    };
}

// value: a read of the specimen brick that takes the machine it is on, and runs `run` in the context it is asked in.
function asking(run: (context: Context) => Promise<unknown>): Handler {
    return bind(
        {
            answers: wire.any(),
            errors: [leaked],
            example: 'specimen look',
            inputs: { on: { help: 'the machine', how: 'on' } },
            mark: 'reads',
            name: 'specimen.look',
            summary: 'Look at the specimen.',
        },
        async (context) => await run(context),
    );
}

// value: the words of a line of the log after its time and the part it is about, which are tab apart.
function says(line: string | undefined): string {
    return (line ?? '').split('\t').slice(2).join('\t').trim();
}

// value: what the log says of a call whose one program fails, 40 milliseconds after it was asked.
async function failing(failure: Error): Promise<string> {
    const seen = recorded([0, 0, 40, 50, 50]);
    const run = async (): Promise<never> => {
        await Promise.resolve();
        throw failure;
    };
    const runner = timing({ run }, seen.now);
    const read = logging(
        asking(async (context) => await runner.run(context, { program: 'tart' })),
        { log: seen.log, now: seen.now },
    );
    await settled(read.invoke(background(), '{"on":"dev"}'));
    return says(seen.lines[0]);
}

describe('answering', () => {
    test('a call answered writes exactly one line, with the time it took', async () => {
        // Given - a read that takes the 20 milliseconds the clock of the log counts between its start and its end
        const seen = recorded([1000, 1020, 1020]);
        const read = logging(
            asking(async () => await Promise.resolve({})),
            seen,
        );

        // When - it is asked once
        await settled(read.invoke(background(), '{"on":"dev"}'));

        // Then - one line says it, with its duration
        expect([seen.lines.length, says(seen.lines[0])]).toStrictEqual([
            1,
            'specimen.look answered on dev in 20 ms',
        ]);
    });

    test('a call on files of a project names them as they were typed', async () => {
        // Given - a read refused on two files, each carried with the project it is typed in
        const seen = recorded([0, 5, 5]);
        const read = logging(
            asking(async () => await Promise.reject(leaked.of('the tool refused'))),
            { ...seen, typed: imagePath },
        );
        const on = imageFiles('/Users/dev/my project', 'machines/dev.yaml machines/web.yaml');

        // When - it is asked once
        await settled(read.invoke(background(), JSON.stringify({ on })));

        // Then - its line holds no project
        expect(says(seen.lines[0])).toBe(
            'specimen.look refused: specimen.leaked on machines/dev.yaml machines/web.yaml in 5 ms',
        );
    });

    test('a call refused writes one line, with its code and the time it took', async () => {
        // Given - a read that fails after 7 milliseconds on a clock that is told
        const seen = recorded([100, 107, 107]);
        const read = logging(
            asking(async () => await Promise.reject(leaked.of('the tool refused'))),
            seen,
        );

        // When - it is asked once
        await settled(read.invoke(background(), '{"on":""}'));

        // Then - one line, with no target
        expect([seen.lines.length, says(seen.lines[0])]).toStrictEqual([
            1,
            'specimen.look refused: specimen.leaked in 7 ms',
        ]);
    });

    test('a call that runs two programs names the slower of them', async () => {
        // Given - a clock that reads 0 and 5 around the first program, and 5 and 45 around the second
        const seen = recorded([0, 0, 5, 5, 45, 50, 50]);
        const ran = { calls: 0 };
        const runner = timing(
            {
                run: async () => {
                    ran.calls += 1;
                    return await Promise.resolve({ errors: '', exit: 0, output: '' });
                },
            },
            seen.now,
        );
        const read = logging(
            asking(async (context) => {
                await runner.run(context, { args: ['status'], program: '/usr/bin/git' });
                await runner.run(context, { args: ['exec', 'dev', '/bin/true'], program: 'tart' });
                return await Promise.resolve({});
            }),
            { log: seen.log, now: seen.now },
        );

        // When - it is asked once
        await settled(read.invoke(background(), '{"on":"dev"}'));

        // Then - its one line names the program that lasted 40 milliseconds, with its first two words
        expect([ran.calls, seen.lines.length, says(seen.lines[0])]).toStrictEqual([
            2,
            1,
            'specimen.look answered on dev in 50 ms, slowest child tart exec 40 ms',
        ]);
    });

    test('a program that was never started is not named, and one that failed is', async () => {
        // Given - a call that runs one program, which fails in the 40 milliseconds of the clock
        // When - one run fails before its start, and one once started
        const never = await failing(new UnstartedError(leaked, 'tart'));
        const started = await failing(leaked.of('tart'));

        // Then - only the one that ran is the slowest child
        expect([
            never.includes('tart'),
            started.includes('slowest child tart 40 ms'),
        ]).toStrictEqual([false, true]);
    });

    test('a program run outside a call is run and told to none', async () => {
        // Given - a runner that answers, and the background context
        const runner = timing(
            { run: async () => await Promise.resolve({ errors: '', exit: 3, output: '' }) },
            () => 0,
        );

        // When - it runs a program
        const ran = await runner.run(background(), { program: 'git' });

        // Then - its answer is the program's
        expect(ran.exit).toBe(3);
    });
});
