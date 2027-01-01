import { besideOf } from '@spwn/core/kernel/call/beside';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { phased } from '@spwn/core/kernel/call/phased';
import { stopping } from '@spwn/core/kernel/call/stopped';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { wire } from '@spwn/core/kernel/schema/schema';

import { guarded, One } from '../../guarded.ts';
import type { Guards } from '../../guarded.ts';
import { holds, staged } from '../../held.ts';
import type { Operations } from '../../operations.ts';
import { names, read } from './specimens.ts';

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

// value: a make in the three phases its context hands it, each holding at its own gate, saying in `ran` what it did;
// one whose image is `held` fetches none.
export function making(
    at: { readonly claim: Gate; readonly make: Gate },
    ran: string[],
    held = false,
): Handler {
    return bind(
        { ...lasts, example: 'machines create', name: 'machines.create', summary: 'Make.' },
        async (context, input) => {
            const phases = phased(context);
            const id = await phases.claimed(async () => {
                ran.push(`claim ${input.name}`);
                await at.claim.through();
                return input.name;
            }, input.image);
            if (!held) {
                await phases.fetched(input.image);
            }
            return await phases.made({ id, image: input.image }, async () => {
                ran.push(`make ${id}`);
                await at.make.through();
                return id;
            });
        },
    );
}

// value: a make whose claim finds its name's id held and takes the next one free, `<id>-2`, or refuses a name taken
// whole, as the core's claim does; it holds at its make's gate.
export function clashing(at: Gate): Handler {
    return bind(
        { ...lasts, example: 'machines create', name: 'machines.create', summary: 'Make.' },
        async (context, input) => {
            const phases = phased(context);
            const id = await phases.claimed(async () => {
                if (input.name === 'Dev') {
                    throw new Error('machine.taken: Dev');
                }
                return await Promise.resolve(`${input.name.toLowerCase().replaceAll('_', '-')}-2`);
            }, input.image);
            return await phases.made({ id, image: input.image }, async () => {
                await at.through();
                return id;
            });
        },
    );
}

// value: the target each operation line told names, in the order told.
export function targets(lines: readonly unknown[]): readonly string[] {
    return lines.map((line) => {
        const target: unknown =
            typeof line === 'object' && line !== null && 'target' in line ? line.target : undefined;
        return typeof target === 'object' && target !== null && 'name' in target
            ? String(target.name)
            : '';
    });
}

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

// value: an update that makes its copy beside the image, holding at its gate, then swaps the two.
export function replacing(at: Gate, ran: string[]): Handler {
    return bind(
        { ...lasts, example: 'images update', name: 'images.update', summary: 'Replace.' },
        async (context, input) => {
            ran.push(`read ${input.image}`);
            await besideOf(context)(async () => {
                ran.push(`copy ${input.image}`);
                await at.through();
            });
            ran.push(`swap ${input.image}`);
            return input.image;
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

// value: a delete of a machine not made, which stops the make its record names by the token
// handed, and answers what goes on of its fetch.
export const dropping = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'machines delete',
        inputs: { token: { help: 'token', how: 'flag' } },
        mark: 'acts',
        name: 'machines.delete',
        summary: 'Delete.',
    },
    async (context, input) => {
        const left = await stopping(context)(input.token);
        return left === undefined ? 'none' : `${left.image} ${left.why}`;
    },
);

// value: an engine over one lock table whose build pins macos alone, its make staged, the reads, the quick acts
// and a fetch told to end bounded to 50 ms, that ends when `ending` ends.
export function engine(
    calls: readonly Handler[],
    registry: Operations,
    ending: Context = background(),
    heard: Pick<Guards, 'clock' | 'ended' | 'gated'> = {},
): readonly Handler[] {
    const turn = {
        grace: 50,
        wait: async (ms: number) => {
            await Bun.sleep(ms);
        },
    };
    return guarded(new One(), ending, {
        ...heard,
        bound: turn,
        calls: [...calls, stop, read('status', async () => await Promise.resolve('read'))],
        keyed: holds(names),
        log: { write: () => undefined },
        now: () => 0,
        operations: registry,
        staged: staged(names),
        turn,
    });
}

// value: each operation of the registry, by its call and its state, sorted.
export function sorted(registry: Operations): readonly string[] {
    return registry
        .list()
        .map((one) => `${one.call} ${one.state}`)
        .toSorted();
}
