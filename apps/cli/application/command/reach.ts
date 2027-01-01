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

// value: what ssh exits with when it could not log in or its connection broke, which a command may exit with as well.
const cut = 255;

// value: the two parts of a session, the command builder and the terminal that runs its words.
export type Seated = Required<Pick<Composed, 'login' | 'seat'>>;
type Login = Seated['login'];
type Reached = Parameters<Login>[0];

// invariant: a login must be valid before a sign-in can be announced. Run it only after that announcement.
export function prepareLogin(
    { login, seat }: Seated,
    asking: Context,
    ...input: Parameters<Login>
): () => Promise<number> {
    const [program = '', ...rest] = login(...input);
    return async () => await seat.session(asking, program, rest);
}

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
    const hostKey = field(document, 'hostKey');
    return {
        address: field(document, 'address'),
        config: field(document, 'config'),
        ...(hostKey === '' ? {} : { hostKey }),
        machine: field(document, 'machine'),
    };
}

// value: a run at this terminal with the machine and command that the login requires.
type Session = (asking: Context, ...input: Parameters<Login>) => Promise<number>;

// invariant: the ssh of a machine whose way into another was cut says only that it broke, so the same words are asked
// again and the refusal they now meet is said after it: the scope, the secret, the machine or the engine that is gone.
// Nothing more is said when they are let, nor of a person's own session, whose answer names no host key.
async function attended(
    ports: Pick<Composed, 'engine'>,
    context: Context,
    asked: readonly string[],
    run: (got: Reached) => Promise<number | undefined>,
): Promise<void> {
    const got = await reachedOf(ports, context, asked);
    const exit = await run(got);
    if (exit === cut && got.hostKey !== undefined) {
        await reachedOf(ports, context, asked);
    }
}

// value: what a call ends with: as its ssh did when that was cut, whatever was said after it, or as what was said.
function endedBy(exit: number, said: number): number {
    return exit === cut ? exit : said;
}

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
    session: Session | undefined,
): readonly Handler[] {
    switch (meta.name) {
        case sshCall: {
            return [
                stepped(meta, async (context, input) => {
                    const asked = ['machines', 'ssh', field(input, 'machine')];
                    await attended(
                        ports,
                        context,
                        asked,
                        async (got) => await session?.(context, got, undefined),
                    );
                }),
            ];
        }
        case execCall: {
            return [
                stepped(meta, async (context, input) => {
                    const command = words(input, 'command');
                    const machine = field(input, 'machine');
                    const asked = ['machines', 'exec', machine, '--', ...command];
                    await attended(
                        ports,
                        context,
                        asked,
                        async (got) => await session?.(context, got, command),
                    );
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
    session: Session | undefined,
): boolean {
    if (asksHelp(args)) {
        return false;
    }
    return session === undefined || seat === undefined || (named === sshCall && !seat.here());
}

// invariant: `machines ssh` and `machines exec` ask the engine the same call, which refuses what it declares, then run
// the system's own ssh at this terminal on Spwn's own configuration alone (`-F`), from the words `login` of the machine
// brick builds, `--` before the machine, so his own file never adds a forwarding to them and no machine nor word is
// read as an option; the exit is ssh's, which is the command's. `machines ssh` opens a session only with a
// person at this terminal, and is refused otherwise before the engine is asked; with no seat or no ssh composed, both
// are refused so, and none ends well having run nothing. `machines exec` hands the command as its words, each quoted
// whole for the machine's shell, as one word after the machine. No word of what the engine answered reaches ssh but the
// machine and its configuration, and no environment is handed. A refusal of the engine, Spwn closed included, is said
// before ssh runs, and why a machine's own session was cut after it, which still exits as ssh did.
export async function reached(
    ports: Pick<
        Composed,
        | 'engine'
        | 'login'
        | 'name'
        | 'needsTerminal'
        | 'notOpen'
        | 'reaches'
        | 'refusedLast'
        | 'seat'
    >,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const { login, name = '', needsTerminal, reaches = [], seat } = ports;
    let exit = 0;
    let session: Session | undefined;
    if (login !== undefined && seat !== undefined) {
        session = async (asking, ...input) => {
            const run = prepareLogin({ login, seat }, asking, ...input);
            exit = await run();
            return exit;
        };
    }
    const program = new Program({
        calls: reaches.flatMap((meta) => reachOf(ports, meta, session)),
        name,
    });
    const [named, found] = program.named(args);
    if (!found) {
        return undefined;
    }
    if (personless(named, args, seat, session)) {
        return say(out, needsTerminal, 'refused');
    }
    let answered: 'helped' | number | undefined;
    try {
        answered = await answeredHere(program, context, out, args);
    } catch (error) {
        if (error === closed) {
            return endedBy(exit, await unopened(ports, context, out));
        }
        throw error;
    }
    if (answered === 'helped') {
        return 0;
    }
    return endedBy(exit, answered ?? exit);
}
