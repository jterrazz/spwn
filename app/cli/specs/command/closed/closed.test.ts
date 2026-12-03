import type { Handler } from '@spwn/core/kernel/call/call';
import { bind } from '@spwn/core/kernel/call/call';
import { badUsage } from '@spwn/core/kernel/command/modes';
import { background } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { closed } from '../../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../../application/gateway/engine.ts';
import { Alone } from '../../../infrastructure/outbound/engine/alone.ts';
import { commands } from '../../../infrastructure/outbound/terminal/commands.ts';
import { listed } from '../../../infrastructure/outbound/terminal/listed.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, refusing, sayings } from '../__setup__/run.ts';

async function declared(): Promise<readonly [Readonly<Record<string, string>>, readonly string[]]> {
    const { commands: list } = await listed();
    return commands(list, {});
}

function named(name: string): Handler {
    return bind(
        {
            answers: wire.document('', {}),
            errors: [],
            example: name.replace('.', ' '),
            inputs: {},
            mark: 'reads',
            name,
            summary: 'A call.',
        },
        async () => await Promise.resolve({}),
    );
}

// value: whether words asked of what answers alone were refused as closed, and how many times the memory was recalled.
async function alone(
    answering: Alone,
    words: readonly string[],
    recalls: () => number,
): Promise<readonly [boolean, number]> {
    const before = recalls();
    let refused: unknown;
    try {
        await answering.ask(background(), words, () => undefined);
    } catch (error) {
        refused = error;
    }
    return [refused === closed, recalls() - before];
}

describe('closed', () => {
    // invariant: the list of commands is what the command line reads of them: each exception names its call, a bare
    // noun the call of its command declared `bare`, and the commands declared `closed` are the ones that answer with
    // Spwn closed.
    test('testTheListOfCommandsIsWhatTheCommandLineReads', async () => {
        // Given - the list of commands the command line holds
        const [excepted, shut] = await declared();

        // Then - its exceptions and bare nouns name their calls, and `memory dump` alone of the two answers closed
        expect([excepted.reset, excepted.devices, excepted.machines]).toStrictEqual([
            'memory.reset',
            'devices.list',
            'machines.list',
        ]);
        expect([shut.includes('memory dump'), shut.includes('machines list')]).toStrictEqual([
            true,
            false,
        ]);
    });

    // invariant: with the engine not there, only a command that names a call the program recalls reaches the memory:
    // it is routed first by the declarations of every call, and any other command declared `closed`, `status` among
    // them, says that Spwn is not open without the memory recalled, so without its lock taken.
    test('testOnlyACallTheProgramRecallsTakesTheMemoryWithSpwnClosed', async () => {
        // Given - what answers alone, which recalls the memory for `memory.dump` alone
        const [excepted] = await declared();
        let recalled = 0;
        const answering = new Alone({
            calls: [named('engine.status'), named('memory.dump'), named('engine.logs')],
            excepted,
            name: 'spwn-next',
            recall: async () => {
                recalled += 1;
                return await Promise.resolve({
                    calls: [named('memory.dump')],
                    done: () => undefined,
                });
            },
            recalled: ['memory.dump'],
        });
        const recalls = (): number => recalled;
        const said: (readonly [boolean, number])[] = [];
        for (const words of [['status'], ['logs'], ['uninstall'], ['memory', 'dump']]) {
            said.push(await alone(answering, words, recalls));
        }

        // Then - only `memory dump` recalls the memory, once, and every other is closed
        expect(said).toStrictEqual([
            [true, 0],
            [true, 0],
            [true, 0],
            [false, 1],
        ]);
    });

    // invariant: with the engine not there, a command declared `closed` is answered by what answers alone, and any
    // other says that Spwn is not open, never asking it.
    test('testACommandDeclaredClosedIsAnsweredWithSpwnClosed', async () => {
        // Given - an engine that is closed, and what answers alone, which keeps what it is asked
        const [, shut] = await declared();
        const said = await sayings();
        const ended: (readonly [number, boolean])[] = [];
        for (const args of [
            ['memory', 'dump', '--json'],
            ['memory', 'dump', '--store', 'probe.one'],
            ['machines', 'list'],
            ['memory', 'reset', '--confirm', 'reset'],
        ]) {
            const { data, drawn: out } = drawn(said, pipe);
            const answered: string[][] = [];
            const answering: Engine = {
                ask: async (_context, words, each: (answer: Answer) => void) => {
                    answered.push([...words]);
                    each({ call: 'memory.dump', document: { rows: [] }, words: '' });
                    await Promise.resolve();
                },
            };
            const run = new Run({
                alone: answering,
                closed: shut,
                data,
                drawn: out,
                engine: refusing(closed),
                notOpen: said['not-open'],
            });
            ended.push([await run.do(background(), args), answered.length === 1]);
        }

        // Then - `memory dump` is answered alone, and the others say that Spwn is not open, exit 3
        expect(ended).toStrictEqual([
            [0, true],
            [0, true],
            [3, false],
            [3, false],
        ]);
    });

    // invariant: a destructive command asks for its typed word: the command line hands `--yes` and `--confirm` to the
    // program unchanged, and a `--yes` given to a call that names its word is refused, its words said back.
    test('a yes is handed to the program unchanged, which refuses it for its typed word', async () => {
        // Given - an engine that refuses `--yes` as a bad usage
        const said = await sayings();
        const { data, drawn: out, errors } = drawn(said, pipe);
        const asked: string[][] = [];
        const engine: Engine = {
            ask: async (_context, words) => {
                asked.push([...words]);
                await Promise.reject(badUsage.of(words.join(' ')));
            },
        };
        const run = new Run({ data, drawn: out, engine, notOpen: said['not-open'] });

        // When - `memory reset --yes` is typed
        const exit = await run.do(background(), ['memory', 'reset', '--yes']);

        // Then - the words reach the engine whole, and its refusal is the command's, exit 2
        expect([exit, asked]).toStrictEqual([2, [['memory', 'reset', '--yes']]]);
        expect(errors.said).toContain('memory reset --yes');
    });
});
