// value: one end of a connection the wire runs on: what it reads, a chunk at a time and nothing once the other end is
// gone, what it writes, and, where the connection knows it, when nothing it wrote waits for its reader.
export type Connection = {
    readonly drained?: () => Promise<void>;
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

const blanks = /^[\t\n\r ]*$/u;

function blank(line: string): boolean {
    return blanks.test(line);
}

function joined(parts: readonly Uint8Array[]): Uint8Array {
    const whole = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
    let at = 0;
    for (const part of parts) {
        whole.set(part, at);
        at += part.length;
    }
    return whole;
}

// invariant: a line is read as UTF-8, a byte that is no letter read as U+FFFD, as Go's decoder reads a text; the
// blank lines between two values are skipped, as Go's decoder skips the blanks between two values. Each byte is
// searched once and copied once, and a line is read by a loop, so neither a long line nor a long watch grows what
// the reading holds beyond the line it is on.
export function lines(connection: Connection): Lines {
    let rest: Uint8Array = new Uint8Array(0);
    let parts: Uint8Array[] = [];
    let ended = false;
    const next = async (): Promise<string | undefined> => {
        for (;;) {
            const end = rest.indexOf(newline);
            if (end !== -1) {
                const line = decoder.decode(joined([...parts, rest.subarray(0, end)]));
                parts = [];
                rest = rest.subarray(end + 1);
                if (!blank(line)) {
                    return line;
                }
                continue;
            }
            if (rest.length > 0) {
                parts.push(rest);
                rest = new Uint8Array(0);
            }
            const chunk = ended ? undefined : await connection.read();
            if (chunk === undefined) {
                ended = true;
                const last = decoder.decode(joined(parts));
                parts = [];
                return blank(last) ? undefined : last;
            }
            rest = chunk;
        }
    };
    const drain = async (): Promise<void> => {
        rest = new Uint8Array(0);
        parts = [];
        while (!ended) {
            ended = (await connection.read()) === undefined;
        }
    };
    return { drain, next };
}
