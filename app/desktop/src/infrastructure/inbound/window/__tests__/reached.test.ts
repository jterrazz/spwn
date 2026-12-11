import { describe, expect, test } from 'vitest';

import type { Call, Engine, EngineLine } from '../../../../application/gateway/engine.ts';
import type { Ran, Shell } from '../../../../application/gateway/shell.ts';
import { working } from '../../../../application/gateway/work.ts';
import type { Work } from '../../../../application/gateway/work.ts';
import { desk } from '../desk.ts';
import type { Calling } from '../desk.ts';
import type { Later } from '../reached.ts';

// value: a work of one proof alone, so what another proof left pending is never awaited by it.
function alone(): Work {
    return working((error) => {
        throw error;
    });
}

// value: an engine whose line is the one given, which reads no page, and answers a stop and refuses a delete.
function engineOf(line: EngineLine, calls: Call[]): Engine {
    return {
        act: async (call) => {
            calls.push(call);
            return await Promise.resolve(
                call.call === 'machines.delete'
                    ? { state: 'refused', why: `refused ${call.target ?? ''}` }
                    : { says: `made ${call.call}`, state: 'done' },
            );
        },
        follow: (heard) => {
            heard(line);
            return () => undefined;
        },
        list: () => () => undefined,
        navigate: () => () => undefined,
        plan: async () => await Promise.resolve({ state: 'refused', why: 'no plan is read' }),
        read: (_page, _asked, heard) => {
            heard({ state: 'absent' });
            return () => undefined;
        },
    };
}

// value: the shell of a proof, with what it can reach of a machine.
function shellOf(reach: Pick<Shell, 'exec' | 'terminal'>): Shell {
    return {
        app: 'Spwn',
        allow: () => undefined,
        drawn: () => undefined,
        keep: () => undefined,
        kept: () => undefined,
        system: 'macos',
        ...reach,
    };
}

// value: a wait that never ends by itself.
const held: Later = () => undefined;

function pressed(call: string, target: string): Calling {
    return { asks: { kind: 'none' }, call, kind: 'call', label: call, target, weight: 'plain' };
}

const RAN: Ran = {
    cut: false,
    ended: false,
    exit: 0,
    output: 'Linux aarch64\n',
    said: '',
    state: 'ran',
};

describe('reached', () => {
    test('open terminal on a machine opens Terminal through the shell, never the engine, in the window words', async () => {
        // Given - a desk on an engine that runs, over a shell that opens a terminal on dev and refuses one on lab
        const work = alone();
        const calls: Call[] = [];
        const opened: string[] = [];
        const shell = shellOf({
            terminal: async (machine) => {
                opened.push(machine);
                return await Promise.resolve(
                    machine === 'dev'
                        ? { state: 'done' }
                        : { state: 'refused', why: 'Terminal did not open' },
                );
            },
        });
        const reaching = desk(engineOf({ state: 'running' }, calls), shell, work, held);

        // When - Open terminal is pressed on dev, then on lab
        reaching.make(pressed('machines.ssh', 'dev'));
        await work.settled();
        const first = reaching.held().told;
        reaching.make(pressed('machines.ssh', 'lab'));
        await work.settled();

        // Then - the shell opened both, the engine was asked nothing, and each is said in the window's words
        expect([opened, calls]).toStrictEqual([['dev', 'lab'], []]);
        expect(first).toStrictEqual({ says: 'A terminal opens on dev.', state: 'done' });
        expect(reaching.held().told).toStrictEqual({
            says: 'No terminal opened on lab: Terminal did not open',
            state: 'refused',
        });
    });

    test('run a command asks it in its own sheet, runs its words alone through the shell, and holds what it wrote', async () => {
        // Given - a desk on an engine that runs, over a shell that runs a command and says what it was given
        const work = alone();
        const calls: Call[] = [];
        const ran: (readonly string[])[] = [];
        const shell = shellOf({
            exec: async (machine, command) => {
                ran.push([machine, ...command]);
                return await Promise.resolve(RAN);
            },
        });
        const reaching = desk(engineOf({ state: 'running' }, calls), shell, work, held);

        // When - Run a command is pressed on dev, a quote left open is run, then a command, and the sheet is closed
        reaching.make(pressed('machines.exec', 'dev'));
        const asking = reaching.held().command;
        reaching.run('echo "open');
        const refused = reaching.held().command?.ran?.state;
        reaching.run(`uname -sm 'a b' $HOME;ls`);
        await work.settled();
        const done = reaching.held().command?.ran;
        reaching.run(undefined);

        // Then - the sheet asked dev, the open quote ran nothing, the words alone ran, and what it wrote was held
        expect([asking?.machine, refused]).toStrictEqual(['dev', 'refused']);
        expect([ran, calls]).toStrictEqual([[['dev', 'uname', '-sm', 'a b', '$HOME;ls']], []]);
        expect(done).toBe(RAN);
        expect(reaching.held().command).toBeUndefined();
    });

    // invariant: a command is never run in silence: the sheet says at once that it runs, or that its machine is starting
    // invariant: while the window's start of it is pending, and runs it only once that start was answered (QA-FINAL-B's
    // invariant: F4).
    test('a command asked while its machine starts says so at once, and runs once the start is answered (F4)', async () => {
        // Given - a desk whose start of dev waits for the engine, over a shell that runs a command
        const work = alone();
        const ran: (readonly string[])[] = [];
        const { promise: up, resolve: answered } = Promise.withResolvers<undefined>();
        const engine: Engine = {
            ...engineOf({ state: 'running' }, []),
            act: async (call) => {
                await up;
                return { says: `made ${call.call}`, state: 'done' };
            },
        };
        const shell = shellOf({
            exec: async (machine, command) => {
                ran.push([machine, ...command]);
                return await Promise.resolve(RAN);
            },
        });
        const reaching = desk(engine, shell, work, held);

        // When - dev is started, then a command is run on it before the engine answered the start
        reaching.make(pressed('machines.start', 'dev'));
        reaching.make(pressed('machines.exec', 'dev'));
        reaching.run('uname -a');
        await Promise.resolve();
        const waiting = reaching.held().command;
        const before = [...ran];
        answered(undefined);
        await work.settled();
        await work.settled();

        // Then - the sheet said at once that dev is starting and ran nothing, then ran the command once dev was up
        expect([waiting?.running, waiting?.says]).toStrictEqual([
            true,
            'dev is starting: the command runs once it is up.',
        ]);
        expect(before).toStrictEqual([]);
        expect(ran).toStrictEqual([['dev', 'uname', '-a']]);
        expect(reaching.held().command?.ran).toBe(RAN);
        expect(reaching.held().command?.running).toBe(false);
    });

    test('a command on a machine that is not starting says at once that it runs (F4)', () => {
        // Given - a desk over a shell whose command never ends
        const reaching = desk(
            engineOf({ state: 'running' }, []),
            shellOf({ exec: async () => await Promise.withResolvers<Ran>().promise }),
            alone(),
            held,
        );

        // When - a command is run on dev
        reaching.make(pressed('machines.exec', 'dev'));
        reaching.run('uname -a');

        // Then - the sheet says it runs, before anything answered
        expect(reaching.held().command?.says).toBe('Running on dev…');
    });

    test('in the demo, open terminal and run a command are calls of the demo, and reach no machine', () => {
        // Given - a desk on the demo, over a shell that could reach a machine
        const calls: Call[] = [];
        const reached: string[] = [];
        const shell = shellOf({
            exec: async (machine) => {
                reached.push(machine);
                return await Promise.resolve(RAN);
            },
            terminal: async (machine) => {
                reached.push(machine);
                return await Promise.resolve({ state: 'done' });
            },
        });
        const reaching = desk(engineOf({ state: 'demo' }, calls), shell, alone(), held);

        // When - Open terminal then Run a command are pressed on linux-dev
        reaching.make(pressed('machines.ssh', 'linux-dev'));
        reaching.make(pressed('machines.exec', 'linux-dev'));

        // Then - the demo was asked both calls, the shell reached nothing, and no sheet of a command was opened
        expect(calls.map((call) => call.call)).toStrictEqual(['machines.ssh', 'machines.exec']);
        expect(reached).toStrictEqual([]);
        expect(reaching.held().command).toBeUndefined();
    });

    test('what a call became leaves once done, and a refusal stays until it is dismissed', async () => {
        // Given - a desk whose waits are kept, a stop the engine does and a delete it refuses
        const work = alone();
        const waits: { readonly ms: number; readonly end: () => void }[] = [];
        const shell = shellOf({});
        const reaching = desk(engineOf({ state: 'running' }, []), shell, work, (ms, end) => {
            waits.push({ end, ms });
        });

        // When - the stop is done and its wait ends, then the delete is refused and dismissed
        reaching.make(pressed('machines.stop', 'dev'));
        await work.settled();
        const done = reaching.held().told;
        for (const wait of waits) {
            wait.end();
        }
        const gone = reaching.held().told.state;
        reaching.make(pressed('machines.delete', 'dev'));
        await work.settled();
        const refused = reaching.held().told;
        reaching.dismiss();

        // Then - the done one was said, then left after its one wait; the refusal waited for nothing, and left
        expect([done, gone]).toStrictEqual([{ says: 'made machines.stop', state: 'done' }, 'none']);
        expect(waits.map((wait) => wait.ms)).toStrictEqual([6000]);
        expect(refused).toStrictEqual({ says: 'refused dev', state: 'refused' });
        expect(reaching.held().told.state).toBe('none');
    });

    test('the remedy setup.own, which asks a yes, is held as the question of a sheet, and a sheet left calls nothing (QA-FIX-8 ruling)', async () => {
        // Given - a desk on an engine that runs, and the remedy the engine hands, which asks a yes
        const work = alone();
        const calls: Call[] = [];
        const reaching = desk(engineOf({ state: 'running' }, calls), shellOf({}), work);
        const remedy: Calling = {
            asks: { kind: 'yes' },
            call: 'setup.own',
            kind: 'call',
            label: 'Set up this Mac',
            weight: 'primary',
        };

        // When - it is pressed, then its sheet is left
        reaching.make(remedy);
        const { asking } = reaching.held();
        reaching.answer(undefined);
        await work.settled();

        // Then - held as the question of a sheet; left, nothing was asked of the engine
        expect([asking, calls, reaching.held().asking]).toStrictEqual([remedy, [], undefined]);
    });
});
