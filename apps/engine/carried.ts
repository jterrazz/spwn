import type { Core } from '@spwn/core/engine/engine';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Duplex } from 'node:stream';

import type { Bound } from './bounded.ts';
import { closedOn } from './serve.ts';

// value: one connection a program of a machine opened at its door.
export type Inward = Parameters<Parameters<NonNullable<Core['doors']>>[1]>[1];

// value: whether as many bytes as said may still be taken of a machine.
export type Fits = (size: number) => boolean;

// invariant: what comes past what its machine may send ends the connection, and is not read.
export function within(connection: Inward, fits: Fits): Inward['read'] {
    return async () => {
        const chunk = await connection.read();
        if (chunk !== undefined && !fits(chunk.length)) {
            connection.close();
            return;
        }
        return chunk;
    };
}

// value: how long the other side may take to end once a machine ended its own, in milliseconds.
const linger = 10_000;

// value: the next time a stream takes more bytes, or its end.
async function room(socket: Duplex): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const ready = (): void => {
        resolve(undefined);
    };
    socket.once('drain', ready);
    socket.once('close', ready);
    if (!socket.destroyed) {
        await promise;
    }
    socket.off('drain', ready);
    socket.off('close', ready);
}

async function upward(connection: Inward, socket: Duplex, rest: Uint8Array): Promise<void> {
    for (
        let chunk: Uint8Array | undefined = rest;
        chunk !== undefined && !socket.destroyed;
        chunk = await connection.read()
    ) {
        if (chunk.length > 0 && !socket.write(chunk)) {
            await room(socket);
        }
    }
    socket.end();
}

// invariant: bytes go both ways between a connection of a machine and a socket, in order and unread but for `heard`. No
// more is read of one side before the other took what came, so a slow reader holds one piece of it here and no more.
// Both sides are ended together, at once when the context ends.
export async function carried(
    context: Context,
    connection: Inward,
    socket: Duplex,
    asked: {
        readonly heard: (bytes: Uint8Array) => void;
        readonly rest: Uint8Array;
        readonly wait: Bound['wait'];
    },
): Promise<void> {
    const over = new AbortController();
    const unwatch = closedOn(context, () => {
        socket.destroy();
        connection.close();
    });
    const sending = async (): Promise<void> => {
        await upward(connection, socket, asked.rest);
        await asked.wait(linger, over.signal);
        socket.destroy();
    };
    const sent = sending();
    try {
        for await (const chunk of socket) {
            if (chunk instanceof Uint8Array) {
                asked.heard(chunk);
                connection.write(chunk);
                await connection.drained();
            }
        }
    } catch {
        return;
    } finally {
        unwatch();
        over.abort();
        socket.destroy();
        connection.close();
        await sent;
    }
}
