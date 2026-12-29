import { login } from '@spwn/core';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { closed } from '../gateway/engine.ts';
import type { Output } from '../gateway/output.ts';
import type { Seat } from '../gateway/terminal.ts';
import type { Composed } from './composed.ts';
import { answeredHere } from './local.ts';
import { asksHelp } from './options.ts';
import { say } from './refused.ts';
import { unopened } from './unopened.ts';

// value: the two calls the command line answers by running the system's own ssh, by the names the engine declares
// them under; their declarations are the engine's, handed in `reaches`.
const sshCall = 'machines.ssh';
const execCall = 'machines.exec';

// value: the two calls of a paired Mac no build can make yet: no pairing gives the address nor the sender they need.
const unmade = new Set(['machines.unlock', 'machines.wake']);

// value: what the engine answers of a machine reached, as the login of the machine brick reads it.
type Reached = Parameters<typeof login>[0];

export function field(document: unknown, key: string): string {
    const held: unknown =
        typeof document === 'object' && document !== null ? Reflect.get(document, key) : undefined;
    return typeof held === 'string' ? held : '';
}

export function words(document: unknown, key: string): readonly string[] {
    const held: unknown =
        typeof document === 'object' && document !== null ? Reflect.get(document, key) : undefined;
    return Array.isArray(held) ? held.filter((one): one is string => typeof one === 'string') : [];
}

export async function reachedOf(
    ports: Pick<Composed, 'engine'>,
    context: Context,
    asked: readonly string[],
): Promise<Reached> {
    let document: unknown;
    await ports.engine?.ask(context, asked, (answer) => {
        ({ document } = answer);
    });
    return {
        address: field(document, 'address'),
        config: field(document, 'config'),
        machine: field(document, 'machine'),
    };
}

// value: a run of ssh at this terminal, from its argv, whose exit is kept as the command's.
type Session = (asking: Context, argv: readonly string[]) => Promise<void>;

// value: a call answered here by one step, handed the input the words typed; it answers no document.
function stepped(meta: Meta, step: (asking: Context, input: unknown) => Promise<void>): Handler {
    return {
        invoke: async (asking, raw) => {
            await step(asking, raw === '' ? {} : JSON.parse(raw));
            return {};
        },
        meta: () => meta,
    };
}

// value: the call of a declaration the command line answers by running ssh, none for any other declaration.
function reachOf(
    ports: Pick<Composed, 'engine'>,
    meta: Meta,
    session: Session,
): readonly Handler[] {
    switch (meta.name) {
        case sshCall: {
            return [
                stepped(meta, async (asking, input) => {
                    const got = await reachedOf(ports, asking, [
                        'machines',
                        'ssh',
                        field(input, 'machine'),
                    ]);
                    await session(asking, login(got, undefined));
                }),
            ];
        }
        case execCall: {
            return [
                stepped(meta, async (asking, input) => {
                    const command = words(input, 'command');
                    const machine = field(input, 'machine');
                    const got = await reachedOf(ports, asking, [
                        'machines',
                        'exec',
                        machine,
                        '--',
                        ...command,
                    ]);
                    await session(asking, login(got, command));
                }),
            ];
        }
        default: {
            return [];
        }
    }
}

// value: whether the words ask no help, and run ssh where it cannot run: with no seat or no ssh composed, where no
// session runs at all, or a session a person types in with no person at this terminal.
function personless(
    named: string,
    args: readonly string[],
    seat: Seat | undefined,
    ssh: string,
): boolean {
    if (asksHelp(args)) {
        return false;
    }
    return seat === undefined || ssh === '' || (named === sshCall && !seat.here());
}

// value: whether the words name a call of a paired Mac no build can make yet.
function recovers(ports: Pick<Composed, 'named'>, args: readonly string[]): boolean {
    const [call, found] = ports.named?.(args) ?? ['', false];
    return found && unmade.has(call);
}

// invariant: `machines ssh` and `machines exec` ask the engine the same call, which refuses what it declares, then run
// the system's own ssh at this terminal on Spwn's own configuration alone (`-F`), from the words `login` of the machine
// brick builds, `--` before the machine, so his own file never adds a forwarding to them and no machine nor word is
// read as an option; the exit is ssh's, which is the command's. `machines ssh` opens a session only with a
// person at this terminal, and is refused otherwise before the engine is asked; with no seat or no ssh composed, both
// are refused so, and none ends well having run nothing. `machines exec` hands the command as its words, each quoted
// whole for the machine's shell, as one word after the machine. No word of what the engine answered reaches ssh but the
// machine and its configuration, and no environment is handed. A refusal of the engine, Spwn closed included, is said
// before ssh runs. `machines unlock` and `machines wake` are refused in one sentence, whatever follows them, with Spwn
// open or closed, and nothing is asked.
export async function reached(
    ports: Pick<
        Composed,
        | 'engine'
        | 'name'
        | 'named'
        | 'needsTerminal'
        | 'noRecovery'
        | 'notOpen'
        | 'reaches'
        | 'refusedLast'
        | 'seat'
        | 'ssh'
    >,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    if (recovers(ports, args)) {
        return say(out, ports.noRecovery, 'refused');
    }
    const { name = '', needsTerminal, reaches = [], seat, ssh = '' } = ports;
    let exit = 0;
    const session: Session = async (asking, argv) => {
        const [program = '', ...rest] = argv;
        exit = (await seat?.session(asking, program, rest)) ?? 0;
    };
    const program = new Program({
        calls: reaches.flatMap((meta) => reachOf(ports, meta, session)),
        name,
    });
    const [named, found] = program.named(args);
    if (!found) {
        return undefined;
    }
    if (personless(named, args, seat, ssh)) {
        return say(out, needsTerminal, 'refused');
    }
    let answered: 'helped' | number | undefined;
    try {
        answered = await answeredHere(program, context, out, args);
    } catch (error) {
        if (error === closed) {
            return await unopened(ports, context, out);
        }
        throw error;
    }
    if (answered === 'helped') {
        return 0;
    }
    return answered ?? exit;
}
