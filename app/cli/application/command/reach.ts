import { login } from '@spwn/core';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { closed } from '../gateway/engine.ts';
import type { Output } from '../gateway/output.ts';
import type { Seat } from '../gateway/terminal.ts';
import { answeredHere, asksHelp } from './local.ts';
import { say } from './refused.ts';
import type { Run } from './run.ts';

// value: the three calls the command line answers by running the system's own ssh, by the names the engine declares
// them under; their declarations are the engine's, handed in `reaches`.
const sshCall = 'machines.ssh';
const execCall = 'machines.exec';
const unlockCall = 'machines.unlock';

// value: what the engine answers of a machine reached, as the login of the machine brick reads it.
type Reached = Parameters<typeof login>[0];

// value: what the engine answers of a paired Mac the owner's ssh reaches before its disk is unlocked: its address, and
// the known hosts its pre-boot host key is kept in, as `machines.unlock` declares it.
type Unlocking = { readonly address: string; readonly known: string };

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

// invariant: `machines unlock` runs the owner's own ssh on no configuration file, so nothing of his reaches the
// session, at the Mac's address, by password alone and no key nor agent, since the pre-boot sshd asks the password
// that unlocks the disk; its host key, another than the Mac's, is kept at its first use in a file of known hosts of its
// own and must be the same at every later unlock. `--` stands before the address.
function preboot(got: Unlocking): readonly string[] {
    return [
        '-F',
        'none',
        '-o',
        'PreferredAuthentications=password',
        '-o',
        'PubkeyAuthentication=no',
        '-o',
        'IdentityAgent=none',
        '-o',
        'StrictHostKeyChecking=accept-new',
        '-o',
        `UserKnownHostsFile=${got.known}`,
        '-o',
        'GlobalKnownHostsFile=none',
        '-o',
        'UpdateHostKeys=no',
        '--',
        got.address,
    ];
}

// value: the one document the engine answers to the words, read by the keys the caller takes from it and no other.
async function read(run: Run, context: Context, asked: readonly string[]): Promise<unknown> {
    let document: unknown;
    await run.composed.engine?.ask(context, asked, (answer) => {
        ({ document } = answer);
    });
    return document;
}

export async function reachedOf(
    run: Run,
    context: Context,
    asked: readonly string[],
): Promise<Reached> {
    const document = await read(run, context, asked);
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
function reachOf(run: Run, meta: Meta, session: Session): readonly Handler[] {
    const { ssh = '' } = run.composed;
    switch (meta.name) {
        case sshCall: {
            return [
                stepped(meta, async (asking, input) => {
                    const got = await reachedOf(run, asking, [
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
                    const got = await reachedOf(run, asking, [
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
        case unlockCall: {
            return [
                stepped(meta, async (asking, input) => {
                    const document = await read(run, asking, [
                        'machines',
                        'unlock',
                        field(input, 'mac'),
                    ]);
                    const got = {
                        address: field(document, 'address'),
                        known: field(document, 'known'),
                    };
                    await session(asking, [ssh, ...preboot(got)]);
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
    return (
        seat === undefined ||
        ssh === '' ||
        ((named === sshCall || named === unlockCall) && !seat.here())
    );
}

// invariant: `machines ssh` and `machines exec` ask the engine the same call, which refuses what it declares, then run
// the system's own ssh at this terminal on Spwn's own configuration alone (`-F`), from the words `login` of the machine
// brick builds, `--` before the machine, so his own file never adds a forwarding to them and no machine nor word is
// read as an option; the exit is ssh's, which is the command's. `machines ssh`, and `machines unlock`, whose password
// is typed by a person, open a session only with a person at this terminal, and are refused otherwise before the
// engine is asked; with no seat or no ssh composed, all three are refused so, and none ends well having run nothing. `machines exec` hands the command as its words, each quoted whole for the machine's shell, as one
// word after the machine. No word of what the engine answered reaches ssh but the machine, its configuration and an
// unlock's address and known hosts, and no environment is handed. A refusal of the engine, Spwn closed included, is
// said before ssh runs.
export async function reached(
    run: Run,
    context: Context,
    out: Output,
    args: readonly string[],
): Promise<number | undefined> {
    const { name = '', needsTerminal, notOpen, reaches = [], seat, ssh = '' } = run.composed;
    let exit = 0;
    const session: Session = async (asking, argv) => {
        const [program = '', ...rest] = argv;
        exit = (await seat?.session(asking, program, rest)) ?? 0;
    };
    const program = new Program({
        calls: reaches.flatMap((meta) => reachOf(run, meta, session)),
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
            return say(out, notOpen);
        }
        throw error;
    }
    if (answered === 'helped') {
        return 0;
    }
    return answered ?? exit;
}
