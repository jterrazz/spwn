import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { operatingOn } from '@spwn/core/kernel/command/operation';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';
import { cancelledCopy } from '@spwn/core/machine/machine/contract/cancelled';

import { aborted } from '../../bounded.ts';
import { guarded, One } from '../../guarded.ts';
import { holds } from '../../held.ts';
import type { Operation, Operations } from '../../registry.ts';
import { names } from './specimens.ts';

export type Lasting = {
    readonly handler: Handler;
    readonly ran: () => boolean;
    readonly release: () => void;
    readonly started: Promise<undefined>;
};

const declared = {
    answers: wire.any(),
    errors: [],
    inputs: {
        image: { help: 'image', how: 'flag' },
        machine: { help: 'machine', how: 'flag' },
        name: { help: 'name', how: 'flag' },
    },
    lasts: 'operation',
} as const;

// value: a call that lasts as an operation, under the name given, which runs until `release` is called, then answers
// what it is handed; it ends refused when its context ends first, unless it was released before.
export function lasting(name: string, confirms: boolean, answer: unknown): Lasting {
    const released = Promise.withResolvers<undefined>();
    const began = Promise.withResolvers<undefined>();
    let ran = false;
    const run = async (context: Context): Promise<unknown> => {
        ran = true;
        began.resolve(undefined);
        const ended = Promise.withResolvers<undefined>();
        context.signal.addEventListener('abort', () => {
            ended.reject(new Error('cancelled'));
        });
        await Promise.race([released.promise, ended.promise]);
        return answer;
    };
    const named = {
        ...declared,
        example: name.replace('.', ' '),
        name,
        summary: `Change ${name}.`,
    };
    const handler = confirms
        ? bind({ ...named, confirm: () => ({ consequence: 'it runs' }), mark: 'confirm' }, run)
        : bind({ ...named, mark: 'acts' }, run);
    return {
        handler,
        ran: () => ran,
        release: () => {
            released.resolve(undefined);
        },
        started: began.promise,
    };
}

export const made = { made: true };

// value: the same call as one that `halts`: it stops when the person who asked goes, and says it was cancelled.
export function halting(one: Lasting): Lasting {
    const { invoke, meta } = one.handler;
    const handler = {
        invoke: async (context: Context, input: string) => {
            try {
                return await invoke(context, input);
            } catch {
                throw cancelledCopy.of('dev');
            }
        },
        meta: () => ({ ...meta(), halts: true }) as const,
    };
    return { ...one, handler };
}

async function atOnce(): Promise<void> {
    await Promise.resolve();
}

// value: the engine's calls over one turn, its lock table keyed by the core's names, the registry and the journal's
// lines kept, in the engine's context given; a quick act waits 1 ms for the turn, on a wait that ends at once.
export function engine(
    calls: readonly Handler[],
    registry: Operations,
    asked: { readonly ending?: Context; readonly journal?: string[] },
): readonly Handler[] {
    return guarded(new One(), asked.ending ?? background(), {
        calls,
        keep: async (_context, name) => {
            asked.journal?.push(name);
            await Promise.resolve();
        },
        keyed: holds(names),
        log: { write: () => undefined },
        now: () => 0,
        operations: registry,
        turn: { grace: 1, wait: atOnce },
    });
}

export function found(handlers: readonly Handler[], name: string): Handler {
    const handler = handlers.find((one) => one.meta().name === name);
    if (handler === undefined) {
        throw new Error(`no call ${name}`);
    }
    return handler;
}

// value: a context that writes each operation line it is told into `lines`, then throws once `gone.hung` is true, as
// a connection whose asker hung up.
export function asker(lines: unknown[], gone: { readonly hung: boolean }): Context {
    return operatingOn(given(background()), (document) => {
        if (gone.hung) {
            throw new Error('EPIPE');
        }
        lines.push(document);
    });
}

export const reading = { hung: false };

// value: one field of a line told, as text, empty when the line holds no text there.
export function fieldOf(line: unknown, field: string): string {
    if (typeof line !== 'object' || line === null) {
        return '';
    }
    const read: unknown = Object.entries(line).find(([key]) => key === field)?.[1];
    return typeof read === 'string' ? read : '';
}

// value: the first operation the registry holds, or tells, in that state.
export async function reached(registry: Operations, state: string): Promise<Operation> {
    const held = registry.list().find((one) => one.state === state);
    if (held !== undefined) {
        return held;
    }
    const { promise, resolve } = Promise.withResolvers<Operation>();
    const unwatch = registry.watched((one) => {
        if (one.state === state) {
            resolve(one);
        }
    });
    const one = await promise;
    unwatch();
    return one;
}

export function states(registry: Operations): readonly string[] {
    return registry.list().map((one) => `${one.call} ${one.state}`);
}

// value: a quick act, which holds the turn and answers at once.
export const quick = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'machines start',
        inputs: {},
        mark: 'acts',
        name: 'machines.start',
        summary: 'Start.',
    },
    async () => await Promise.resolve(made),
);

// value: a make that ends well once its context ends.
export const stubborn = bind(
    {
        ...declared,
        example: 'machines create',
        mark: 'acts',
        name: 'machines.create',
        summary: 'Make, and end well once cancelled.',
    },
    async (context) => {
        await aborted(context.signal);
        return made;
    },
);
