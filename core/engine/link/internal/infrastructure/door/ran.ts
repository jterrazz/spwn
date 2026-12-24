// value: what a command run in a guest printed on each stream, its output as the very bytes it wrote and never as text,
// and the status it ended with.
export type Ran = { readonly errors: string; readonly exit: number; readonly output: Uint8Array };

// value: a command cut by its context, with what it had printed when it was.
export class CutError extends Error {
    override readonly name = 'CutError';
    readonly ran: Ran;

    constructor(ran: Ran) {
        super('the command was cut by its context');
        this.ran = ran;
    }
}

// value: a stream kept up to its most bytes, so a guest that prints without end fills no memory, and whether it said
// more than that.
export function bounded(most: number): {
    readonly add: (chunk: Buffer) => void;
    readonly kept: () => Buffer;
    readonly over: () => boolean;
} {
    const parts: Buffer[] = [];
    let size = 0;
    let more = false;
    return {
        add: (chunk) => {
            const room = most - size;
            more ||= chunk.length > room;
            if (room > 0) {
                const part = chunk.subarray(0, room);
                parts.push(part);
                size += part.length;
            }
        },
        kept: () => Buffer.concat(parts),
        over: () => more,
    };
}
