import { Crowded } from '@spwn/core/engine/engine/contract';
import type { Connection as Accepted } from '@spwn/core/engine/system/contract';
import { encoder } from '@spwn/core/kernel/command/lines';
import { toldLine } from '@spwn/core/kernel/command/wire';
import type { Mode } from '@spwn/core/kernel/failure/mode';

// value: the most one program holds of the engine at once: its connections, and the bytes of what it asks and of the
// answers it has not read, each counted apart, so no caller loses its answer for the length of what it asked.
export type Share = { readonly bytes: number; readonly connections: number };

// value: the share of a program. The window holds about fifteen connections and a command line two; one answer waits
// for its reader up to 8 MiB (`listened.ts`).
export const share: Share = { bytes: 64 * 1024 * 1024, connections: 256 };

// value: a connection counted in its program's share: the bytes of its line the engine holds, how much of a byte order
// mark the line opened with, whether it began and became a call, its read that waits and what ends it, and the reading out of one refused.
type Counted = {
    asked: number;
    begun: boolean;
    readonly connection: Accepted;
    gone: Promise<void> | undefined;
    mark: number;
    reading: Promise<Uint8Array | undefined> | undefined;
    started: boolean;
    stop: (() => void) | undefined;
};

// value: what a program holds: its connections, how many refused ones are still read out, and whether the log said it
// was refused.
type Program = { readonly held: Set<Counted>; leaving: number; told: boolean };

// value: a connection let in, and what takes it out of the count once its call ended and nothing it wrote waits; or one refused, and its end.
export type Let =
    | { readonly connection: Accepted; readonly left: () => Promise<void> }
    | { readonly gone: Promise<void> };

const newline = 0x0a;

// value: what a program refused is to do: for the connections it holds, and for what it sends.
const connected = new Crowded(
    'let that program finish what it asked and close its connections, or quit it, then ask again',
);
const asking = new Crowded('ask less at once from that program, or quit it, then ask again');

function told(connection: Accepted, mode: Mode, why: string): void {
    const line = toldLine({ failure: mode.of(why), kind: 'failure' });
    connection.write(encoder.encode(`${line}\n`));
}

// invariant: a refused connection is read to the end of its line before it is closed, what it reads dropped at once:
// closed with bytes unread, the system would reset it, and its program would never read why. One that sends on past
// `most` bytes is closed all the same.
async function readOut(
    connection: Accepted,
    most: number,
    reading = connection.read(),
): Promise<void> {
    let dropped = 0;
    let chunk = await reading;
    while (chunk !== undefined && !chunk.includes(newline) && dropped <= most) {
        dropped += chunk.length;
        chunk = await connection.read();
    }
    connection.close();
}

// value: the byte order mark a line may open with, which reads as nothing.
const mark: readonly number[] = [0xef, 0xbb, 0xbf];
const blanks: ReadonlySet<number> = new Set([0x09, 0x0d, 0x20]);

// value: whether the line still holds nothing with one byte more, as the wire skips a line of blanks.
function blank(counted: Counted, byte: number): boolean {
    if (byte === mark[counted.mark]) {
        counted.mark += 1;
        return true;
    }
    if (!blanks.has(byte) || (counted.mark !== 0 && counted.mark !== mark.length)) {
        return false;
    }
    counted.mark = mark.length;
    return true;
}

// invariant: a line becomes a call once it is whole and not blank; the blank ones before it are held no more.
function taken(counted: Counted, chunk: Uint8Array): void {
    let at = 0;
    for (; at < chunk.length && !counted.begun; at += 1) {
        const byte = chunk[at] ?? 0;
        if (byte === newline && (counted.mark === 0 || counted.mark === mark.length)) {
            counted.asked = chunk.length - at - 1;
            counted.mark = 0;
        } else if (!blank(counted, byte)) {
            counted.begun = true;
            at -= 1;
        }
    }
    if (counted.begun && chunk.includes(newline, at)) {
        counted.started = true;
        counted.reading = undefined;
    }
}

// value: the next bytes of a connection, or nothing at once when its read is ended by a refusal; the read itself goes on
// for the reading out.
async function readOf(counted: Counted): Promise<Uint8Array | undefined> {
    if (counted.gone !== undefined) {
        return undefined;
    }
    const { promise, resolve } = Promise.withResolvers<Uint8Array | undefined>();
    const reading = async (): Promise<Uint8Array | undefined> => {
        const chunk = await counted.connection.read();
        resolve(chunk);
        return chunk;
    };
    counted.stop = () => {
        resolve(undefined);
    };
    counted.reading = reading();
    return await promise;
}

// value: the bytes of a line that is no call yet, which the engine can let go.
const unasked = (one: Counted): number => (one.started ? 0 : one.asked);
const unread = (one: Counted): number => one.connection.waiting();

// invariant: what is bounded is what one program holds, known by the process the kernel names at the other end, so
// the one refused is the one that holds too much, and no program is ever refused for what another holds. A peer
// whose process the kernel does not name is not counted: one gone already, which holds nothing.
export class Shares {
    readonly #most: Share;
    readonly #programs = new Map<number, Program>();
    readonly #say: (line: string) => void;

    constructor(most: Share, say: (line: string) => void) {
        this.#most = most;
        this.#say = say;
    }

    // invariant: a connection past its program's share is told why and closed, with none of the others touched. As many
    // refused ones as its share are read out at once; one more is closed at once.
    let(pid: number | undefined, connection: Accepted, say = told): Let {
        if (pid === undefined) {
            return {
                connection,
                left: async () => {
                    await Promise.resolve();
                },
            };
        }
        const program = this.#programs.get(pid) ?? { held: new Set(), leaving: 0, told: false };
        if (program.held.size >= this.#most.connections) {
            const why = `one program (pid ${String(pid)}) already holds ${String(program.held.size)} connections to Spwn, the most it may`;
            this.#refused(program, why);
            say(connection, connected, why);
            return { gone: this.#leaving(pid, program, connection) };
        }
        this.#programs.set(pid, program);
        const counted: Counted = {
            asked: 0,
            begun: false,
            connection,
            gone: undefined,
            mark: 0,
            reading: undefined,
            started: false,
            stop: undefined,
        };
        program.held.add(counted);
        return {
            connection: this.#counting(pid, program, counted),
            left: async () => {
                if (counted.gone === undefined) {
                    counted.asked = 0;
                }
                await counted.gone;
                await connection.settled();
                program.held.delete(counted);
                this.#forgotten(pid, program);
            },
        };
    }

    async #leaving(pid: number, program: Program, connection: Accepted): Promise<void> {
        if (program.leaving >= this.#most.connections) {
            connection.close();
            return;
        }
        program.leaving += 1;
        try {
            await readOut(connection, this.#most.bytes);
        } finally {
            program.leaving -= 1;
            this.#forgotten(pid, program);
        }
    }

    #forgotten(pid: number, program: Program): void {
        if (program.held.size === 0 && program.leaving === 0) {
            this.#programs.delete(pid);
        }
    }

    // invariant: a line refused ends its read at once with an error, so the wire lets go of what it kept of it and no
    // call comes of it; its connection is closed by its reading out, never before.
    #counting(pid: number, program: Program, counted: Counted): Accepted {
        const { connection } = counted;
        return {
            ...connection,
            close: () => {
                if (counted.gone === undefined) {
                    connection.close();
                }
            },
            read: async () => {
                const chunk = await readOf(counted);
                if (chunk !== undefined && !counted.started && counted.gone === undefined) {
                    counted.asked += chunk.length;
                    this.#asked(pid, program);
                }
                if (counted.gone !== undefined) {
                    throw new Error('the line was refused past the share of its program');
                }
                if (chunk !== undefined && !counted.started) {
                    taken(counted, chunk);
                }
                return chunk;
            },
            write: (bytes) => {
                connection.write(bytes);
                if (connection.waiting() > 0) {
                    this.#unread(pid, program);
                }
            },
        };
    }

    // invariant: past the bytes it may ask, a program is refused its heaviest line that is no call yet, and the next,
    // until it is back within them: it is told, and never becomes a call. A call that runs is never told so, since it
    // may have acted.
    #asked(pid: number, program: Program): void {
        let all = [...program.held].reduce((sum, one) => sum + one.asked, 0);
        const why = `one program (pid ${String(pid)}) asks more than ${this.#size()} at once`;
        for (const one of [...program.held].toSorted((a, b) => unasked(b) - unasked(a))) {
            if (all <= this.#most.bytes || unasked(one) === 0) {
                return;
            }
            all -= one.asked;
            this.#refused(program, why);
            told(one.connection, asking, why);
            one.asked = 0;
            one.gone = readOut(one.connection, this.#most.bytes, one.reading);
            one.stop?.();
        }
    }

    // invariant: past the bytes it may leave unread, the connection of a program that leaves the most is cut, and the
    // next, whether its call runs or ended: no word would reach it.
    #unread(pid: number, program: Program): void {
        let all = [...program.held].reduce((sum, one) => sum + unread(one), 0);
        const why = `one program (pid ${String(pid)}) leaves more than ${this.#size()} of answers unread`;
        for (const one of [...program.held].toSorted((a, b) => unread(b) - unread(a))) {
            if (all <= this.#most.bytes) {
                return;
            }
            all -= unread(one);
            this.#refused(program, why);
            one.connection.cut();
        }
    }

    #size(): string {
        return `${String(this.#most.bytes / 1024 / 1024)} MiB`;
    }

    // invariant: the log says a program was refused once, until it holds nothing more, however often it asks again.
    #refused(program: Program, why: string): void {
        if (!program.told) {
            program.told = true;
            this.#say(`a connection was refused or cut: ${why}`);
        }
    }
}
