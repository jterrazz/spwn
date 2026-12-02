import type { Handler } from '../../../call/call.ts';
import { background } from '../../../confirmation/context.ts';
import type { Connection, Dialled } from '../../lines.ts';
import { remote, serve } from '../../wire.ts';

type Queue = {
    chunks: Uint8Array[];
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
export function pipe(): readonly [Dialled, Dialled] {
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

// value: an end of a connection whose reads after the first fail, as a reader that broke.
export function breaking(end: Dialled): Dialled {
    let reads = 0;
    return {
        close: end.close,
        read: async () => {
            reads += 1;
            return reads === 1
                ? await end.read()
                : await Promise.reject(new Error('the reader broke'));
        },
        write: end.write,
    };
}

// value: one connection served to its end by `serve`, its end closed after, whatever the serving answered.
export async function servedOn(
    there: Connection & { readonly close: () => void },
    handlers: readonly Handler[],
): Promise<void> {
    try {
        await serve(background(), there, handlers);
    } catch {
        there.close();
        return;
    }
    there.close();
}

// value: the calls, asked of a program in another process: each connection served by `serve` on the other end.
export function across(handlers: readonly Handler[]): Handler[] {
    return handlers.map((handler) =>
        remote(handler.meta(), async () => {
            const [here, there] = pipe();
            void servedOn(there, handlers);
            return await Promise.resolve(here);
        }),
    );
}

const decoder = new TextDecoder();

// value: what the engine writes back to one line served on a connection of its own.
export async function served(handlers: readonly Handler[], line: string): Promise<string> {
    const asked = [new TextEncoder().encode(`${line}\n`)];
    let written = '';
    await serve(
        background(),
        {
            read: async () => await Promise.resolve(asked.shift()),
            write: (bytes) => {
                written += decoder.decode(bytes);
            },
        },
        handlers,
    );
    return written;
}

// value: each line served, beside what the engine wrote when it holds what is wanted, else beside what it wrote.
export async function judged(
    handlers: readonly Handler[],
    cases: readonly (readonly [line: string, want: string])[],
): Promise<readonly (readonly [string, string])[]> {
    return await Promise.all(
        cases.map(async ([line, want]) => {
            const written = await served(handlers, line);
            return [line, written.includes(want) ? want : written] as const;
        }),
    );
}
