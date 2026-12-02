import { capacity } from './pipe.ts';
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

// invariant: every verb of a child is a call of the driver, told to the scheduler first; a write past 64 KiB its
// program has not read is refused, and a write leaves the input unanswered until the driver next reads the child.
export function childOf(processes: Processes, proc: Proc, streams: Streams): Child {
    const { scheduler } = processes;
    const { feed } = proc;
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
            processes.took('child/closed');
            streams.output.unread();
            streams.errors.unread();
            await Promise.resolve();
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
            if (bytes.length === 0) {
                return await Promise.resolve({ value: 0 });
            }
            if (ended || !proc.alive) {
                unproven('a write to a program whose input ended, or that ended');
            }
            if (streams.input.held + bytes.length > capacity) {
                unproven('a write past 64 KiB its program has not read');
            }
            feed.unread = true;
            streams.input.put(bytes);
            return await Promise.resolve({ value: bytes.length });
        },
    };
}
