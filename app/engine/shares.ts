import { busy } from '@spwn/core/engine/engine/contract';
import type { Connection as Accepted } from '@spwn/core/engine/system/contract';
import { encoder } from '@spwn/core/kernel/command/lines';
import { toldLine } from '@spwn/core/kernel/command/wire';

// value: the most one program holds of the engine at once: its connections, and the bytes they keep in memory, asked
// and not yet read, all of them counted together.
export type Share = { readonly bytes: number; readonly connections: number };

// value: the share of a program. The window holds about fifteen connections and a command line two; one answer waits
// for its reader up to 8 MiB (`listened.ts`).
export const share: Share = { bytes: 64 * 1024 * 1024, connections: 256 };

// value: a connection counted in its program's share: the bytes of its line the engine holds, whether it began and became
// a call, its read that waits and what ends it, and the reading out of one refused.
type Counted = {
    asked: number;
    begun: boolean;
    readonly connection: Accepted;
    gone: Promise<void> | undefined;
    reading: Promise<Uint8Array | undefined> | undefined;
    started: boolean;
    stop: (() => void) | undefined;
};

// value: what a program holds: its connections, how many refused ones are still read out, and whether the log said it
// was refused.
type Program = { readonly held: Set<Counted>; leaving: number; told: boolean };

// value: a connection let in, and what takes it out of the count once it ended; or one refused, and its end.
export type Let =
    | { readonly connection: Accepted; readonly left: () => Promise<void> }
    | { readonly gone: Promise<void> };

const newline = 0x0a;

function told(connection: Accepted, why: string): void {
    const line = toldLine({ failure: busy.of(why), kind: 'failure' });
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

// value: whether bytes are all blanks, as the wire skips a line of them.
function blank(bytes: Uint8Array): boolean {
    return bytes.every(
        (byte) => byte === 0x20 || (byte >= 0x09 && byte <= newline) || byte === 0x0d,
    );
}

// invariant: a line becomes a call once it is whole and not blank; the blank ones before it are held no more.
function taken(counted: Counted, chunk: Uint8Array): void {
    let rest = chunk;
    for (let end = rest.indexOf(newline); end !== -1; end = rest.indexOf(newline)) {
        if (!counted.begun && blank(rest.subarray(0, end))) {
            counted.asked -= end + 1;
            rest = rest.subarray(end + 1);
            continue;
        }
        counted.started = true;
        counted.reading = undefined;
        return;
    }
    counted.begun ||= !blank(rest);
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

// value: the bytes one connection makes the engine hold.
const weight = (one: Counted): number => one.asked + one.connection.waiting();

// value: those it can let go: a line that is no call yet, or what waits for its reader.
const loose = (one: Counted): number => (one.started ? one.connection.waiting() : one.asked);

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
            say(connection, why);
            return { gone: this.#leaving(pid, program, connection) };
        }
        this.#programs.set(pid, program);
        const counted: Counted = {
            asked: 0,
            begun: false,
            connection,
            gone: undefined,
            reading: undefined,
            started: false,
            stop: undefined,
        };
        program.held.add(counted);
        return {
            connection: this.#counting(pid, program, counted),
            left: async () => {
                await counted.gone;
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
                    this.#weighed(pid, program);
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
                    this.#weighed(pid, program);
                }
            },
        };
    }

    // invariant: past the bytes of its share, a program loses the connection that lets go of the most, and the next,
    // until it is back within it. A line that is no call yet is told it was refused, and never becomes one. A call is
    // never told so, since it may have acted: one that does not read is cut, and any other keeps its answer.
    #weighed(pid: number, program: Program): void {
        let all = [...program.held].reduce((sum, one) => sum + weight(one), 0);
        if (all <= this.#most.bytes) {
            return;
        }
        const why = `one program (pid ${String(pid)}) makes Spwn hold more than ${String(this.#most.bytes / 1024 / 1024)} MiB for it`;
        for (const one of [...program.held].toSorted((a, b) => loose(b) - loose(a))) {
            if (all <= this.#most.bytes || loose(one) === 0) {
                return;
            }
            all -= loose(one);
            this.#refused(program, why);
            if (one.started) {
                one.connection.cut();
            } else {
                told(one.connection, why);
                one.asked = 0;
                one.gone = readOut(one.connection, this.#most.bytes, one.reading);
                one.stop?.();
            }
        }
    }

    // invariant: the log says a program was refused once, until it holds nothing more, however often it asks again.
    #refused(program: Program, why: string): void {
        if (!program.told) {
            program.told = true;
            this.#say(`a connection was refused or cut: ${why}`);
        }
    }
}
