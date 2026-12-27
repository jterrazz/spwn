import { bind, bindWatch } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Dialled } from '@spwn/core/kernel/command/lines';
import type { Action } from '@spwn/core/kernel/confirmation/confirmation';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { counted } from '@spwn/core/kernel/confirmation/counting';
import { failed, refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { wire } from '@spwn/core/kernel/schema/schema';

// value: the names of an engine whose build pins macos alone, whose make derives an id by lowercasing its name, and
// whose other images are built in a guest named as the core names it, a dot a dash.
export const names = {
    built: (image: string) => `build-${image.replaceAll('.', '-')}`,
    idOf: (name: string) => name.toLowerCase(),
    next: (image: string) => `next-${image}`,
    pinned: ['macos'],
};

export const leaked = new Mode({
    code: 'specimen.leaked',
    repair: 'ask it again',
    type: failed,
    when: 'the tool refused',
});

export const inner = new Mode({
    code: 'specimen.inner',
    repair: 'fix the inner step',
    type: refused,
    when: 'the inner step refused',
});

export const stalled = new Mode({
    code: 'specimen.stalled',
    repair: 'ask it again',
    type: failed,
    when: 'the tool stalled',
});

const anything = wire.any();

// value: what a promise ended on: its value, or what it was refused with.
export async function settled(promise: Promise<unknown> | undefined): Promise<unknown> {
    try {
        return await promise;
    } catch (error) {
        return error;
    }
}

export function confirmed(name: string): () => Action {
    return () => ({ consequence: `the specimen ${name} runs` });
}

// value: an act of the specimen brick, which asks the word and runs `run`.
export function act(
    name: string,
    run: () => Promise<unknown>,
    errors: readonly Mode[] = [leaked],
): Handler {
    return bind(
        {
            answers: anything,
            confirm: confirmed(name),
            errors,
            example: `specimen ${name}`,
            inputs: {},
            mark: 'confirm',
            name: `specimen.${name}`,
            summary: `Run the specimen ${name}.`,
        },
        run,
    );
}

// value: an act of the specimen brick that fails on what `made` makes each time it runs.
export function failing(name: string, made: () => Error, errors?: readonly Mode[]): Handler {
    return act(
        name,
        async () => {
            await Promise.resolve();
            throw made();
        },
        errors,
    );
}

// value: a call marked `acts` that asks no word, under the whole name it is declared by, as `images.build` or
// `engine.beat`.
export function change(
    name: string,
    run: () => Promise<unknown>,
    errors: readonly Mode[] = [leaked],
): Handler {
    return bind(
        {
            answers: anything,
            errors,
            example: name.replace('.', ' '),
            inputs: {},
            mark: 'acts',
            name,
            summary: `Change ${name}.`,
        },
        run,
    );
}

// value: a call marked `acts` under the whole name it is declared by, taking the words named as its input, so the lock
// table reads the keys it takes from them.
export function naming(
    name: string,
    words: readonly string[],
    run: () => Promise<unknown>,
): Handler {
    return bind(
        {
            answers: anything,
            errors: [leaked],
            example: name.replace('.', ' '),
            inputs: Object.fromEntries(words.map((word) => [word, { help: word, how: 'flag' }])),
            mark: 'acts',
            name,
            summary: `Change ${name}.`,
        },
        run,
    );
}

// value: a read of the specimen brick, which asks no word, so is no act.
export function read(name: string, run: () => Promise<unknown>): Handler {
    return bind(
        {
            answers: anything,
            errors: [leaked],
            example: `specimen ${name}`,
            inputs: {},
            mark: 'reads',
            name: `specimen.${name}`,
            summary: `Read the specimen ${name}.`,
        },
        run,
    );
}

// value: a watch of the specimen brick, which runs `run` with the hand it says each document by.
export function watch(
    name: string,
    run: (context: Context, each: (document: unknown) => void) => Promise<void>,
): Handler {
    return bindWatch(
        {
            answers: anything,
            errors: [leaked],
            example: `specimen ${name}`,
            inputs: {},
            mark: 'reads',
            name: `specimen.${name}`,
            summary: `Watch the specimen ${name}.`,
        },
        async (context, _input, each) => {
            await run(context, each);
        },
    );
}

type Queue = {
    readonly chunks: Uint8Array[];
    closed: boolean;
    readonly waiting: ((chunk?: Uint8Array) => void)[];
};

function pushed(queue: Queue, chunk: Uint8Array): void {
    if (queue.closed) {
        return;
    }
    const waiting = queue.waiting.shift();
    if (waiting === undefined) {
        queue.chunks.push(chunk);
    } else {
        waiting(chunk);
    }
}

async function pulled(queue: Queue): Promise<Uint8Array | undefined> {
    const chunk = queue.chunks.shift();
    if (chunk !== undefined || queue.closed) {
        return chunk;
    }
    return await new Promise((resolve) => {
        queue.waiting.push(resolve);
    });
}

function shut(queue: Queue): void {
    queue.closed = true;
    for (const waiting of queue.waiting.splice(0)) {
        waiting();
    }
}

// value: the two ends of a connection held in memory: what one writes the other reads, and closing one ends both ways.
export function joined(): readonly [Dialled, Dialled] {
    const toHere: Queue = { chunks: [], closed: false, waiting: [] };
    const toThere: Queue = { chunks: [], closed: false, waiting: [] };
    const end = (inbound: Queue, outbound: Queue): Dialled => ({
        close: () => {
            shut(outbound);
            shut(inbound);
        },
        read: async () => await pulled(inbound),
        write: (bytes) => {
            pushed(outbound, bytes);
        },
    });
    return [end(toHere, toThere), end(toThere, toHere)];
}

// value: a bound that comes soon, whatever the time it is asked for.
export async function soon(): Promise<void> {
    await Bun.sleep(20);
}

// value: a read that asks a machine for one command, which never answers.
export function waitsOn(machine: string, ...command: readonly string[]): Handler {
    const { run } = counted({
        run: async (_context: Context, _machine: string, _command: readonly string[]) =>
            await Promise.withResolvers<string>().promise,
    });
    return {
        ...read('waiting', async () => await Promise.resolve({})),
        invoke: async (context) => {
            await run(context, machine, command);
        },
    };
}
