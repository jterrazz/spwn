import type { Duplex } from 'node:stream';

import { bufferOf } from './ssh.ts';

// value: the name of the one channel the door opens, in the `@domain` form RFC 4250 section 4.6.1 gives a name of
// one's own.
export const channelType = 'link@spwn';

// value: what a dialer asks the door on the channel: a challenge for its next hello, that hello, one frame, or the
// frame that stops the one still answered; and the door's reply.
export const askChallenge = 0x63;
export const askGreet = 0x67;
export const askSend = 0x73;
export const askStop = 0x74;
const replied = 0x72;

// value: the most bytes one message of the channel holds; a far Mac that says more is cut off.
export const most = 16 * 2 ** 20;

// value: how long a connection may take to prove both keys before the door closes it, in milliseconds.
export const handshake = 10_000;

// value: what the door answers one ask: the bytes the link answered, and the words of its refusal, either or both.
export type Reply = {
    readonly body?: Uint8Array | undefined;
    readonly refused?: string | undefined;
};

export type Message = { readonly body: Buffer; readonly op: number };

function tooMany(size: number): Error {
    return new Error(
        `a message of ${String(size)} bytes is more than the ${String(most)} the link carries`,
    );
}

export function write(op: number, body: Uint8Array): Buffer {
    if (body.length > most) {
        throw tooMany(body.length);
    }
    const head = Buffer.alloc(5);
    head[0] = op;
    head.writeUInt32BE(body.length, 1);
    return Buffer.concat([head, body]);
}

// invariant: the messages of one channel, each an op byte, four bytes of size and the body; a size past `most` ends
// the reading with its error before its body is waited for.
export async function* read(channel: Duplex): AsyncGenerator<Message> {
    let held = Buffer.alloc(0);
    for await (const chunk of channel) {
        held = Buffer.concat([held, bufferOf(chunk)]);
        while (held.length >= 5) {
            const size = held.readUInt32BE(1);
            if (size > most) {
                throw tooMany(size);
            }
            if (held.length < 5 + size) {
                break;
            }
            yield { body: held.subarray(5, 5 + size), op: held[0] ?? 0 };
            held = held.subarray(5 + size);
        }
    }
}

// value: a reply as Go's `json.Marshal` writes it: the body in standard base64 and the refusal, each left out empty.
export function writeReply(reply: Reply): Buffer {
    const fields: string[] = [];
    if (reply.body !== undefined && reply.body.length > 0) {
        fields.push(`"body":${JSON.stringify(Buffer.from(reply.body).toString('base64'))}`);
    }
    if (reply.refused !== undefined && reply.refused !== '') {
        fields.push(`"refused":${JSON.stringify(reply.refused)}`);
    }
    return write(replied, Buffer.from(`{${fields.join(',')}}`));
}

export function readReply(message: Message): Reply {
    if (message.op !== replied) {
        throw new Error('the door answered with something that is no reply');
    }
    const parsed: unknown = JSON.parse(message.body.toString());
    if (typeof parsed !== 'object' || parsed === null) {
        throw new Error('the door answered with something that is no reply');
    }
    return {
        body:
            'body' in parsed && typeof parsed.body === 'string'
                ? Buffer.from(parsed.body, 'base64')
                : undefined,
        refused:
            'refused' in parsed && typeof parsed.refused === 'string' ? parsed.refused : undefined,
    };
}
