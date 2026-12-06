import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';

import { guarded, One } from '../../guarded.ts';
import { holds, staged } from '../../held.ts';
import type { Operations } from '../../operations.ts';
import { read } from './specimens.ts';

// value: a gate the proof holds shut until it lets it go, and that says once it was reached.
export type Gate = {
    readonly letGo: () => void;
    readonly reached: Promise<undefined>;
    readonly through: () => Promise<void>;
};

export function gate(): Gate {
    const shut = Promise.withResolvers<undefined>();
    const come = Promise.withResolvers<undefined>();
    return {
        letGo: () => {
            shut.resolve(undefined);
        },
        reached: come.promise,
        through: async () => {
            come.resolve(undefined);
            await shut.promise;
        },
    };
}

// value: a gate open from the start.
export const open: Gate = {
    letGo: () => undefined,
    reached: Promise.resolve(undefined),
    through: async () => {
        await Promise.resolve();
    },
};

// value: the declaration of a call of the proofs that lasts, an operation, named by an image and a name.
export const lasts = {
    answers: wire.any(),
    errors: [],
    inputs: { image: { help: 'image', how: 'flag' }, name: { help: 'name', how: 'flag' } },
    lasts: 'operation',
    mark: 'acts',
} as const;

// value: a fetch that counts each time it runs, and holds at its gate.
export function fetching(at: Gate, runs: string[]): Handler {
    return bind(
        { ...lasts, example: 'images update', name: 'images.update', summary: 'Fetch.' },
        async (_context, input) => {
            runs.push(`fetch ${input.image}`);
            await at.through();
            return { fetched: [input.image] };
        },
    );
}

// value: a quick act on a machine, which answers its name once it holds its keys.
const stop = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'machines stop',
        inputs: { machine: { help: 'machine', how: 'flag' } },
        mark: 'acts',
        name: 'machines.stop',
        summary: 'Stop.',
    },
    async (_context, input) => await Promise.resolve(`stopped ${input.machine}`),
);

// value: an engine over one lock table whose build pins macos alone, its make staged, the reads and the quick acts
// bounded to 50 ms.
export function engine(calls: readonly Handler[], registry: Operations): readonly Handler[] {
    const named = { idOf: (name: string) => name.toLowerCase(), pinned: ['macos'] };
    return guarded(new One(), background(), {
        calls: [...calls, stop, read('status', async () => await Promise.resolve('read'))],
        keyed: holds(named),
        log: { write: () => undefined },
        now: () => 0,
        operations: registry,
        staged: staged(named),
        turn: {
            grace: 50,
            wait: async (ms) => {
                await Bun.sleep(ms);
            },
        },
    });
}

// value: each operation of the registry, by its call and its state, sorted.
export function sorted(registry: Operations): readonly string[] {
    return registry
        .list()
        .map((one) => `${one.call} ${one.state}`)
        .toSorted();
}
