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

// value: a connection counted in its program's share: the bytes it asked, and whether it was refused since.
type Counted = { asked: number; readonly connection: Accepted; refused: boolean };

// value: what a program holds: its connections, how many refused ones are still read out, and whether the log said it
// was refused.
type Program = { readonly held: Set<Counted>; leaving: number; told: boolean };

// value: a connection let in, and what takes it out of the count once it ended; or one refused, and its end.
export type Let =
    | { readonly connection: Accepted; readonly left: () => void }
    | { readonly gone: Promise<void> };

const newline = 0x0a;

function told(connection: Accepted, why: string): void {
    const line = toldLine({ failure: busy.of(why), kind: 'failure' });
    connection.write(encoder.encode(`${line}\n`));
}

// invariant: a refused connection is read to the end of its line before it is closed, what it reads dropped at once:
// closed with bytes unread, the system would reset it, and its program would never read why. One that sends on past
// `most` bytes is closed all the same.
async function readOut(connection: Accepted, most: number): Promise<void> {
    let dropped = 0;
    while (dropped <= most) {
        const chunk = await connection.read();
        if (chunk === undefined || chunk.includes(newline)) {
            break;
        }
        dropped += chunk.length;
    }
    connection.close();
}

const weight = (one: Counted): number => (one.refused ? 0 : one.asked + one.connection.waiting());

// invariant: what is bounded is what one program holds, known by the process the kernel names at the other end, so
// the one refused is the one that holds too much, and no program is ever refused for what another holds. A peer gone
// before its process was read holds nothing and is not counted.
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
            return { connection, left: () => undefined };
        }
        const program = this.#programs.get(pid) ?? { held: new Set(), leaving: 0, told: false };
        if (program.held.size >= this.#most.connections) {
            const why = `one program (pid ${String(pid)}) already holds ${String(program.held.size)} connections to Spwn, the most it may`;
            this.#refused(program, why);
            say(connection, why);
            return { gone: this.#leaving(pid, program, connection) };
        }
        this.#programs.set(pid, program);
        const counted: Counted = { asked: 0, connection, refused: false };
        program.held.add(counted);
        return {
            connection: this.#counting(pid, program, counted),
            left: () => {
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

    #counting(pid: number, program: Program, counted: Counted): Accepted {
        const { connection } = counted;
        return {
            ...connection,
            read: async () => {
                const chunk = await connection.read();
                counted.asked += chunk?.length ?? 0;
                this.#weighed(pid, program);
                if (counted.refused) {
                    if (chunk?.includes(newline) === false) {
                        await readOut(connection, this.#most.bytes);
                    }
                    throw new Error('the connection was refused past the share of its program');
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

    // invariant: past the bytes of its share, a program loses its heaviest connection, and the next, until it is back
    // within it: one that does not read is cut, since no word would reach it, and one that asks without end is told.
    #weighed(pid: number, program: Program): void {
        const held = [...program.held].toSorted((one, other) => weight(other) - weight(one));
        let all = held.reduce((sum, one) => sum + weight(one), 0);
        for (const one of held) {
            if (all <= this.#most.bytes) {
                return;
            }
            all -= weight(one);
            one.refused = true;
            const why = `one program (pid ${String(pid)}) makes Spwn hold more than ${String(this.#most.bytes / 1024 / 1024)} MiB for it`;
            this.#refused(program, why);
            if (one.connection.waiting() > 0) {
                one.connection.cut();
            } else {
                told(one.connection, why);
            }
        }
    }

    // invariant: the log says a program was refused once, until it holds nothing more, however often it asks again.
    #refused(program: Program, why: string): void {
        if (!program.told) {
            program.told = true;
            this.#say(`a connection was refused: ${why}`);
        }
    }
}
