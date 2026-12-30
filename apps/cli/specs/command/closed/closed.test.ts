import type { Handler } from '@spwn/core/kernel/call/call';
import { bind } from '@spwn/core/kernel/call/call';
import { badUsage } from '@spwn/core/kernel/command/modes';
import { background } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';
import { accounts } from '@spwn/extensions/accounts';
import { activity } from '@spwn/extensions/activity';
import { automations } from '@spwn/extensions/automations';
import { awake } from '@spwn/extensions/awake';
import { ports } from '@spwn/extensions/ports';
import { servers } from '@spwn/extensions/servers';
import { storage } from '@spwn/extensions/storage';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { closed } from '../../../application/gateway/engine.ts';
import type { Answer, Engine } from '../../../application/gateway/engine.ts';
import { Alone } from '../../../infrastructure/outbound/engine/alone.ts';
import { bare, commands } from '../../../infrastructure/outbound/terminal/commands.ts';
import { listed } from '../../../infrastructure/outbound/terminal/listed.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, refusing, sayings } from '../__setup__/run.ts';

function declared(): readonly [Readonly<Record<string, string>>, readonly string[]] {
    const { commands: list } = listed();
    const [excepted, closedOnes] = commands(
        list,
        bare([accounts(), activity(), automations(), awake(), ports(), servers(), storage()]),
    );
    return [excepted, closedOnes];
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

async function importProgress(): Promise<void> {
    // Given - an import that records the start of progress and each request
    const { data, drawn: out } = drawn(sayings(), pipe);
    const events: string[] = [];
    const run = new Run({
        data,
        drawn: out,
        named: () => ['plugins.import', true],
        importing: () => {
            events.push('progress');
        },
        engine: {
            ask: async () => {
                events.push('ask');
                await Promise.resolve();
            },
        },
    });

    // When - import the same draft for a person and for a script
    await run.do(background(), ['plugins', 'import', 'draft']);
    await run.do(background(), ['plugins', 'import', 'draft', '--json']);

    // Then - the terminal announces its read once and the JSON request runs quietly
    expect(events).toStrictEqual(['progress', 'ask', 'ask']);
}

describe('closed', () => {
    test('import announces its reads before asking and leaves JSON quiet', importProgress);

    // invariant: the list of commands is what the command line reads of them: each exception names its call, a bare
    // noun the call of its command declared `bare`, and the commands declared `closed` are the ones that answer with
    // Spwn closed.
    test('testTheListOfCommandsIsWhatTheCommandLineReads', async () => {
        // Given - the list of commands the command line holds
        const [excepted, shut] = declared();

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

    // invariant: each of the fifteen commands declared `bare`, and the seven extensions that declare one, give their noun
    // the call of their verb, every noun that `COMMANDS.md` writes with a verb in brackets.
    test('testEveryBareNounIsTheCallOfItsCommand', () => {
        // Given - the list of commands, and the extensions the program composes
        const [excepted] = declared();
        const nouns: Readonly<Record<string, string>> = {
            accounts: 'accounts.list',
            activity: 'activity.show',
            automations: 'automations.list',
            awake: 'awake.show',
            configuration: 'configuration.show',
            devices: 'devices.list',
            extensions: 'extensions.list',
            images: 'images.list',
            journal: 'journal.show',
            library: 'library.list',
            machinefile: 'machinefile.list',
            machines: 'machines.list',
            needs: 'needs.list',
            permissions: 'permissions.list',
            plugins: 'plugins.list',
            ports: 'ports.list',
            preferences: 'preferences.show',
            servers: 'servers.list',
            settings: 'settings.list',
            sources: 'sources.list',
            storage: 'storage.show',
            vault: 'vault.list',
        };

        // Then - the 22 nouns reach the call of their verb
        expect(Object.keys(nouns)).toHaveLength(22);
        expect(
            Object.fromEntries(Object.keys(nouns).map((noun) => [noun, excepted[noun]])),
        ).toStrictEqual(nouns);
    });

    // invariant: with the engine not there, only a command that names a call the program recalls reaches the memory:
    // it is routed first by the declarations of every call, and any other command declared `closed`, `status` among
    // them, says that Spwn is not open without the memory recalled, so without its lock taken.
    test('testOnlyACallTheProgramRecallsTakesTheMemoryWithSpwnClosed', async () => {
        // Given - what answers alone, which recalls the memory for `memory.dump` alone
        const [excepted] = declared();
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
        const [, shut] = declared();
        const said = sayings();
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

    // invariant: a command that reaches the call of a command declared `closed` by another of its names is answered
    // with Spwn closed too: `engine doctor` is `doctor`'s call, and `engine logs` is `logs`'.
    test(
        'a closed command typed by the full name of its call is answered with Spwn closed',
        closedCalls,
    );

    // invariant: a destructive command asks for its typed word: the command line hands `--yes` and `--confirm` to the
    // program unchanged, and a `--yes` given to a call that names its word is refused, its words said back.
    test('a yes is handed to the program unchanged, which refuses it for its typed word', async () => {
        // Given - an engine that refuses `--yes` as a bad usage
        const said = sayings();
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

async function closedCalls(): Promise<void> {
    // Given - the engine is closed but offline commands are available by their full names
    const [, shut] = declared();
    const said = sayings();
    const calls: Readonly<Record<string, string>> = {
        doctor: 'engine.doctor',
        'engine doctor': 'engine.doctor',
        'engine logs': 'engine.logs',
        logs: 'engine.logs',
        'machines list': 'machines.list',
    };
    const ended: (readonly [number, boolean])[] = [];

    // When - run each command with both words
    for (const args of [
        ['engine', 'doctor'],
        ['engine', 'logs'],
        ['machines', 'list'],
    ]) {
        const { data, drawn: out } = drawn(said, pipe);
        let answered = false;
        const run = new Run({
            alone: {
                ask: async (_context, _words, each: (answer: Answer) => void) => {
                    answered = true;
                    each({ call: 'engine.doctor', document: { findings: [] }, words: '' });
                    await Promise.resolve();
                },
            },
            closed: shut,
            data,
            drawn: out,
            engine: refusing(closed),
            named: (words) => {
                const call = calls[words.join(' ')];
                return call === undefined ? ['', false] : [call, true];
            },
            notOpen: said['not-open'],
        });
        ended.push([await run.do(background(), args), answered]);
    }

    // Then - doctor and logs run locally while listing machines exits with code 3
    expect(ended).toStrictEqual([
        [0, true],
        [0, true],
        [3, false],
    ]);
}
