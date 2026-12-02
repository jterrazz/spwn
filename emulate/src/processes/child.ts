import type { Pipe } from './pipe.ts';
import { unproven, unwaited } from './table.ts';
import type { Exit, Proc, Processes } from './table.ts';

// value: a program started, as the kernel's contract says it.
export interface Child {
    readonly close: () => Promise<void>;
    readonly end: () => Promise<void>;
    readonly errors: () => Promise<Uint8Array | undefined>;
    readonly exited: Promise<Exit>;
    readonly output: () => Promise<Uint8Array | undefined>;
    readonly pid: number;
    readonly write: (bytes: Uint8Array) => Promise<{ readonly value: number }>;
}

// value: the three streams of a program its starter holds the other end of.
export interface Streams {
    readonly errors: Pipe;
    readonly input: Pipe;
    readonly output: Pipe;
}

// invariant: the end of a program, as its starter reads it: each read of the end of a program still alive is a wait
// of the program that drives the machine until it next calls the machine, so the time may jump while that program
// waits for nothing else, and a read it goes on from waits for nothing. Once the end a read was handed came, the
// program is reaped: a number then names nothing.
function exitedOf(processes: Processes, proc: Proc): () => Promise<Exit> {
    let asked: Promise<Exit> | undefined;
    return async () => {
        if (proc.alive) {
            processes.scheduler.endRead(proc.pid);
        }
        asked ??= (async () => {
            try {
                return await proc.waited(unwaited);
            } finally {
                proc.reaped = true;
            }
        })();
        return await asked;
    };
}

const encoder = new TextEncoder();

// value: whether what a program was written so far is, byte for byte, one input a kernel case hands it whole.
function handedWhole(written: readonly number[], inputs: readonly string[]): boolean {
    return inputs.some((input) => {
        const bytes = encoder.encode(input);
        return bytes.length === written.length && bytes.every((byte, at) => written[at] === byte);
    });
}

// invariant: every verb of a child is a call of the driver, told to the scheduler first; a program is written only
// the input a kernel case hands it, whole (PLAN-TS amendment 63), and a write leaves that input unanswered until the
// driver next reads the child; a let go of its streams no case proves on the emulated kernel.
export function childOf(
    processes: Processes,
    proc: Proc,
    streams: Streams,
    inputs: readonly string[],
): Child {
    const { scheduler } = processes;
    const { feed } = proc;
    const written: number[] = [];
    const longest = Math.max(0, ...inputs.map((input) => encoder.encode(input).length));
    let ended = false;
    const exited = exitedOf(processes, proc);
    const read = async (pipe: Pipe): Promise<Uint8Array | undefined> => {
        scheduler.called();
        const chunk = await pipe.read(scheduler.driver());
        feed.unread = false;
        return chunk;
    };
    return {
        close: async () => {
            scheduler.called();
            await Promise.resolve();
            unproven("a let go of a program's two streams");
        },
        end: async () => {
            scheduler.called();
            if (!ended) {
                ended = true;
                streams.input.closed();
            }
            await Promise.resolve();
        },
        errors: async () => await read(streams.errors),
        get exited(): Promise<Exit> {
            return exited();
        },
        output: async () => await read(streams.output),
        pid: proc.pid,
        write: async (bytes) => {
            scheduler.called();
            if (
                written.length + bytes.length > longest ||
                !handedWhole([...written, ...bytes], inputs)
            ) {
                unproven('a write of an input no kernel case hands this program whole');
            }
            if (bytes.length === 0) {
                return await Promise.resolve({ value: 0 });
            }
            if (ended || !proc.alive) {
                unproven('a write to a program whose input ended, or that ended');
            }
            written.push(...bytes);
            feed.unread = true;
            streams.input.put(bytes);
            return await Promise.resolve({ value: bytes.length });
        },
    };
}
