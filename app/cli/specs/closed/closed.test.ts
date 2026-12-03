import type { Handler } from '@spwn/core/kernel/call/call';
import { bind } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { badUsage } from '@spwn/core/kernel/command/modes';
import { wire } from '@spwn/core/kernel/schema/schema';

import { Run } from '../../application/command/run.ts';
import { closed } from '../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../application/gateway/engine.ts';
import { Alone } from '../../infrastructure/outbound/engine/alone.ts';
import { commands } from '../../infrastructure/outbound/terminal/commands.ts';
import { listed } from '../../infrastructure/outbound/terminal/listed.ts';
import { pipe } from '../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, refusing, sayings } from '../__setup__/run.ts';

async function declared(): Promise<readonly [Readonly<Record<string, string>>, readonly string[]]> {
    return commands((await listed()).commands, {});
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

describe('closed', () => {
    // invariant: the list of commands is what the command line reads of them: each exception names its call, a bare
    // noun the call of its command declared `bare`, and the commands declared `closed` are the ones that answer with
    // Spwn closed.
    test('testTheListOfCommandsIsWhatTheCommandLineReads', async () => {
        const [excepted, shut] = await declared();
        expect(excepted.reset).toBe('memory.reset');
        expect([excepted.devices, excepted.machines]).toEqual(['devices.list', 'machines.list']);
        expect(shut).toContain('memory dump');
        expect(shut).not.toContain('machines list');
    });

    // invariant: with the engine not there, only a command that names a call the program recalls reaches the memory:
    // it is routed first by the declarations of every call, and any other command declared `closed`, `status` among
    // them, says that Spwn is not open without the memory recalled, so without its lock taken.
    test('testOnlyACallTheProgramRecallsTakesTheMemoryWithSpwnClosed', async () => {
        const [excepted] = await declared();
        let recalled = 0;
        const answering = new Alone({
            calls: [named('engine.status'), named('memory.dump'), named('engine.logs')],
            excepted,
            name: 'spwn-next',
            recall: async () => {
                recalled += 1;
                return await Promise.resolve({ calls: [named('memory.dump')], done: () => undefined });
            },
            recalled: ['memory.dump'],
        });
        for (const [words, shut, times] of [
            [['status'], true, 0],
            [['logs'], true, 0],
            [['uninstall'], true, 0],
            [['memory', 'dump'], false, 1],
        ] as const) {
            recalled = 0;
            let refused: unknown;
            try {
                await answering.ask(background(), words, () => undefined);
            } catch (error) {
                refused = error;
            }
            expect([words, refused === closed, recalled]).toEqual([words, shut, times]);
        }
    });

    // invariant: with the engine not there, a command declared `closed` is answered by what answers alone, and any
    // other says that Spwn is not open, never asking it.
    test('testACommandDeclaredClosedIsAnsweredWithSpwnClosed', async () => {
        const [, shut] = await declared();
        const said = await sayings();
        for (const [args, exit, asked] of [
            [['memory', 'dump', '--json'], 0, true],
            [['memory', 'dump', '--store', 'probe.one'], 0, true],
            [['machines', 'list'], 3, false],
            [['memory', 'reset', '--confirm', 'reset'], 3, false],
        ] as const) {
            const { data, drawn: out } = drawn(said, pipe);
            const answered: string[][] = [];
            const alone: Engine = {
                ask: async (_context, words, each: (answer: Answer) => void) => {
                    answered.push([...words]);
                    each({ call: 'memory.dump', document: { rows: [] }, words: '' });
                    await Promise.resolve();
                },
            };
            const run = new Run({
                alone,
                closed: shut,
                data,
                drawn: out,
                engine: refusing(closed),
                notOpen: said['not-open'],
            });
            expect([args, await run.do(background(), args), answered.length === 1]).toEqual([args, exit, asked]);
        }
    });

    // invariant: a destructive command asks for its typed word: the command line hands `--yes` and `--confirm` to the
    // program unchanged, and a `--yes` given to a call that names its word is refused before anything is asked.
    test('a yes is no typed word, and is refused before the engine is asked', async () => {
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
        expect(await run.do(background(), ['memory', 'reset', '--yes'])).toBe(2);
        expect(asked).toEqual([['memory', 'reset', '--yes']]);
        expect(errors.said).toContain('memory reset --yes');
    });
});
