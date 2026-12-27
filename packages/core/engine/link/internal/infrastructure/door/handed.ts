import type { Channel } from 'ssh2';

// value: what a command is handed on its input: bytes, or bytes that come in parts.
export type Input = AsyncIterable<Uint8Array> | Uint8Array;

// value: the most a part of bytes held whole takes of them.
const most = 256 * 1024;

function viewed(bytes: Uint8Array): Buffer {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

// value: bytes held whole as parts of them, none of them copied.
async function* parted(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
    for (let at = 0; at < bytes.length; at += most) {
        yield await Promise.resolve(bytes.subarray(at, at + most));
    }
}

// invariant: parts are written one at a time, the next one read only once the channel took the last, so an input of any
// size fills no memory; a channel that closed is handed nothing more, and an input that fails before its end is told to
// `failed`, its end never said to the command. `crossed` is told how many bytes each part took across.
export async function handed(
    channel: Channel,
    input: Input,
    crossed: (bytes: number) => void,
    failed: (why: Error) => void,
): Promise<void> {
    if (input instanceof Uint8Array && input.length <= most) {
        channel.end(viewed(input));
        return;
    }
    const closed = Promise.withResolvers<true>();
    let over = false;
    channel.once('close', () => {
        over = true;
        closed.resolve(true);
    });
    try {
        for await (const part of input instanceof Uint8Array ? parted(input) : input) {
            if (over) {
                return;
            }
            if (!channel.write(viewed(part))) {
                const drained = Promise.withResolvers<true>();
                channel.once('drain', () => {
                    drained.resolve(true);
                });
                await Promise.race([drained.promise, closed.promise]);
            }
            crossed(part.length);
        }
        channel.end();
    } catch (error) {
        failed(error instanceof Error ? error : new Error(String(error)));
    }
}
