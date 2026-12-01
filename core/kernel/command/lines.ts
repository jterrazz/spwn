// value: one end of a connection the wire runs on: what it reads, a chunk at a time and nothing once the other end is
// gone, and what it writes.
export type Connection = {
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly write: (bytes: Uint8Array) => void;
};

// value: a connection a caller dialled, which it closes once its call is answered.
export type Dialled = Connection & { readonly close: () => void };

// value: the lines a connection reads: the next one that holds a value, without its end, the words left before the
// end of the connection counted as one, and nothing at the end; and the rest of what it reads, read to its end.
export type Lines = {
    readonly drain: () => Promise<void>;
    readonly next: () => Promise<string | undefined>;
};

const newline = 0x0a;

const decoder = new TextDecoder();

export const encoder = new TextEncoder();

function blank(line: string): boolean {
    return /^[\t\n\r ]*$/u.test(line);
}

// invariant: a line is read as UTF-8, a byte that is no letter read as U+FFFD, as Go's decoder reads a text; the
// blank lines between two values are skipped, as Go's decoder skips the blanks between two values.
export function lines(connection: Connection): Lines {
    let held = new Uint8Array(0);
    let ended = false;
    const fill = async (): Promise<boolean> => {
        const chunk = ended ? undefined : await connection.read();
        if (chunk === undefined) {
            ended = true;
            return false;
        }
        const joined = new Uint8Array(held.length + chunk.length);
        joined.set(held);
        joined.set(chunk, held.length);
        held = joined;
        return true;
    };
    const taken = (end: number): string => {
        const line = decoder.decode(held.subarray(0, end));
        held = held.slice(Math.min(end + 1, held.length));
        return line;
    };
    const next = async (): Promise<string | undefined> => {
        const end = held.indexOf(newline);
        if (end !== -1) {
            const line = taken(end);
            return blank(line) ? await next() : line;
        }
        if (await fill()) {
            return await next();
        }
        const rest = taken(held.length);
        return blank(rest) ? undefined : rest;
    };
    const drain = async (): Promise<void> => {
        held = new Uint8Array(0);
        if (await fill()) {
            await drain();
        }
    };
    return { drain, next };
}
