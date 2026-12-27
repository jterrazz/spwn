import type { Machine as Held } from '@spwn/core/engine/extensiontest';
import type { Context, Machine, Ran } from '@spwn/core/extension';

import { Awake } from '../../../internal/application/awake.ts';

// value: the use cases with each hold run in the call that asked it, so a proof reads them in order.
export function kept(): Awake {
    const a = new Awake();
    a.start = async (holding) => {
        const done = holding();
        await done;
        return { done };
    };
    return a;
}

// value: what a call said, handed to its `.then`: `answered` when it answered, else the message of its refusal.
export function answering(): string {
    return 'answered';
}

export function refusedWith(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: whether a hold was let go: its context ended.
export function letGo(context: Context | undefined): boolean {
    return context?.signal.aborted === true;
}

// value: the line of the port of root as the lid is held, and as it is let sleep again.
export const holdingLid = [
    'asked: pmset -a disablesleep 1',
    'root: pmset -a disablesleep 1',
    'ended',
];
export const freeingLid = [
    'asked: pmset -a disablesleep 0',
    'root: pmset -a disablesleep 0',
    'ended',
];

export const batt = 'pmset -g batt';
export const clock = 'date -u +%Y-%m-%dT%H:%M:%SZ';

// value: the words of a keep-awake for that term, with the lid closed or on battery when said.
export function term(
    words: string,
    more: { readonly battery?: boolean; readonly lid?: boolean } = {},
): { readonly battery: string; readonly for: string; readonly lid: string } {
    return {
        battery: more.battery === true ? 'true' : '',
        for: words,
        lid: more.lid === true ? 'true' : '',
    };
}

// value: a machine whose holds are watched: the context each `caffeinate` was run with, so a proof sees it let go.
export type Watched = Machine & {
    readonly holds: Context[];
    readonly held: Held;
    readonly ran: string[];
};

// value: a machine of the harness, its every reach the harness's but its runs, which note each hold's context and
// answer as `ran` does, and its port of root, which refuses a context that ended, as a port that asks the owner or runs a program would.
export function watching(
    held: Held,
    ran: (context: Context, command: readonly string[]) => Promise<Ran>,
): Watched {
    const holds: Context[] = [];
    return {
        address: held.address,
        configuration: held.configuration,
        engine: held.engine,
        facts: held.facts,
        entries: held.entries,
        guest: held.guest,
        held,
        history: held.history,
        holds,
        home: held.home,
        installed: held.installed,
        installedEach: held.installedEach,
        name: held.name,
        mark: held.mark,
        now: held.now,
        ran: held.ran,
        read: held.read,
        readEach: held.readEach,
        remember: held.remember,
        remove: held.remove,
        root: async (context, plan) => {
            if (context.signal.aborted) {
                throw new Error(`the port of root refuses ${plan}: its context ended`);
            }
            return await held.root(context, plan);
        },
        run: async (context, ...command) => {
            if (command[0] === 'caffeinate') {
                holds.push(context);
            }
            return await ran(context, command);
        },
        runGiven: held.runGiven,
        turn: held.turn,
        fileNaming: held.fileNaming,
        turnedHere: held.turnedHere,
        upheld: held.upheld,
        turnedOn: held.turnedOn,
    };
}

export function watched(held: Held): Watched {
    return watching(held, async (context, command) => await held.run(context, ...command));
}
