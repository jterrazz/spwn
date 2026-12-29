import { bindPlan } from '@spwn/core/kernel/call/call';
import type { Meta } from '@spwn/core/kernel/call/call';
import { halted } from '@spwn/core/kernel/command/halting';
import { cancelLost } from '@spwn/core/kernel/command/modes';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import type { Answer } from '../../../application/gateway/engine.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from '../__setup__/run.ts';

const build: Meta = bindPlan(
    {
        answers: wire.document('Nothing', {}),
        errors: [],
        example: 'images build',
        halts: true,
        inputs: {},
        mark: 'plans',
        name: 'images.build',
        summary: 'Build.',
    },
    async () => await Promise.resolve({}),
    async () => await Promise.resolve({ steps: [], writes: [] }),
).meta();

const typed = ['images', 'build', 'machines/dev.yaml'];

type Each = (answer: Answer) => void;

// value: what a person reads and the status they get: `told` is what the engine does once it is asked, handed how they
// interrupt.
async function interrupting(
    told: (context: Context, each: Each, interrupt: () => void) => Promise<void>,
    words: readonly string[] = typed,
) {
    const said = sayings();
    const { data, drawn: output, errors, out } = drawn(said, pipe);
    const [context, cancel] = withCancel(background());
    const [gone, leave] = withCancel(background());
    const interrupt = (): void => {
        if (context.signal.aborted) {
            leave();
        }
        cancel();
    };
    const run = new Run({
        data,
        drawn: output,
        ending: () => said['still-ending'],
        engine: {
            ask: async (asked, _words, each) => {
                await told(asked, each, interrupt);
            },
        },
        named: () => ['images.build', true],
        tooLate: said['too-late'],
    });
    const exit = await run.do(context, words, gone);
    return { err: errors.said, exit, out: out.said };
}

// value: an engine that answers what it made all the same.
async function late(context: Context, each: Each, interrupt: () => void): Promise<void> {
    interrupt();
    halted(context, build);
    each({ call: '', document: undefined, words: 'built\n' });
    halted(context, build, true);
    await Promise.resolve();
}

async function never(): Promise<void> {
    await Promise.withResolvers<undefined>().promise;
}

describe('halting', () => {
    test('a second interrupt gives the hand back at once, and claims no more than that the end was asked', async () => {
        // Given - an engine that does not answer the cancel, one too old to hear it among them
        const { err, exit, out } = await interrupting(async (context, _each, interrupt) => {
            interrupt();
            halted(context, build);
            interrupt();
            await never();
        });

        // Then - the command typed is named, and where its end is told
        expect([exit, out]).toStrictEqual([130, '']);
        expect(err).toBe(
            'Spwn was asked to end `spwn-next images build machines/dev.yaml`, and has not said yet that it did\n  repair: once it has ended, `spwn-next journal` says how\n',
        );
    });

    test('a second interrupt says nothing of an act whose cancel was never sent', async () => {
        // Given - an engine that was never reached
        const told = await interrupting(async (_context, _each, interrupt) => {
            interrupt();
            interrupt();
            await never();
        });

        // Then - nothing is claimed of it
        expect(told).toStrictEqual({ err: '', exit: 130, out: '' });
    });

    test('an engine that goes once it was asked to cancel leaves a word, and where to look', async () => {
        // Given - an engine that is killed as it ends the act
        const { err, exit, out } = await interrupting(async (context, _each, interrupt) => {
            interrupt();
            halted(context, build);
            await Promise.reject(cancelLost.of('images.build'));
        });

        // Then - what is not known is said, and the read that tells it
        expect([exit, out]).toStrictEqual([130, '']);
        expect(err).toContain('whether anything was done or left is not known');
        expect(err).toContain('run it with `--plan`');
    });

    test('a cancel that came too late says that the act ran to its end', async () => {
        // Given - an act that ended before its cancel reached it
        const { err, exit, out } = await interrupting(late);
        const program = await interrupting(late, [...typed, '--json']);

        // Then - a person reads the answer, then why; a program the answer alone
        expect([exit, out, err]).toStrictEqual([
            130,
            'built\n',
            'the cancel came too late, so `spwn-next images build machines/dev.yaml` ran to its end\n',
        ]);
        expect([program.exit, program.err, program.out.includes('too-late')]).toStrictEqual([
            130,
            '',
            false,
        ]);
    });

    test('a command nobody interrupts ends as it would', async () => {
        // Given - an engine that answers
        const told = await interrupting(async (_context, each) => {
            each({ call: '', document: undefined, words: 'built\n' });
            await Promise.resolve();
        });

        // Then - it says no more than its answer
        expect(told).toStrictEqual({ err: '', exit: 0, out: 'built\n' });
    });

    test('a forwarded --json keeps the cancellation notice on the terminal', async () => {
        // Given - the other program takes --json while the person reads the command as text
        const result = await interrupting(late, [...typed, '--', 'tool', '--json']);

        // Then - the engine answer and the reason use the same output as an uninterrupted command
        expect(result).toStrictEqual({
            err: 'the cancel came too late, so `spwn-next images build machines/dev.yaml -- tool --json` ran to its end\n',
            exit: 130,
            out: 'built\n',
        });
    });
});
