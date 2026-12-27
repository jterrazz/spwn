import { statusOf } from '@spwn/core/engine/engine/contract';
import type { Connection, Peer } from '@spwn/core/engine/system/contract';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { connect } from 'node:net';
import type { Socket } from 'node:net';

import { serve } from '../../serve.ts';
import type { Share } from '../../shares.ts';
import { unbound } from '../../unbound.ts';
import { grounded, kept } from './ground.ts';

export const user = process.getuid?.() ?? -1;

export const status = '{"call":"engine.status","input":{}}';
export const mebibyte = 1024 * 1024;

const open = bind(
    statusOf,
    async () => await Promise.resolve({ open: true, pid: 0, since: '', socket: '' }),
);

// value: a status whose answer takes 700 KiB.
export const large = bind(
    statusOf,
    async () =>
        await Promise.resolve({ open: true, pid: 0, since: 'a'.repeat(700 * 1024), socket: '' }),
);

// value: three calls asked on connections of their own, then aborted with nothing of their answers read, and what
// `meanwhile` answers while they wait.
export async function aborting(path: string, meanwhile?: () => Promise<string>): Promise<string> {
    const sockets = [connect(path), connect(path), connect(path)];
    for (const socket of sockets) {
        socket.pause();
        socket.on('error', () => undefined);
        socket.write(`${status}\n`);
    }
    await Bun.sleep(200);
    const read = (await meanwhile?.()) ?? '';
    for (const socket of sockets) {
        socket.destroy();
    }
    return read;
}

// value: whether the status is answered within a time, in milliseconds, asked again while it is refused.
export async function answeredWithin(path: string, most: number): Promise<boolean> {
    const until = performance.now() + most;
    while (performance.now() < until) {
        const read = await whole(path, status);
        if (read.includes('"open":true')) {
            return true;
        }
    }
    return false;
}

// value: a connection that says nothing, what it was told, and its end.
export async function silent(path: string): Promise<{ ended: Promise<string>; socket: Socket }> {
    const socket = connect(path);
    const ended = Promise.withResolvers<string>();
    let read = '';
    socket.on('data', (chunk) => {
        read += String(chunk);
    });
    socket.on('error', () => undefined);
    socket.on('close', () => {
        ended.resolve(read);
    });
    await new Promise((resolve) => {
        socket.on('connect', resolve);
    });
    return { ended: ended.promise, socket };
}

// value: what a connection reads back to a line written whole, however long.
export async function whole(path: string, line: string): Promise<string> {
    const { ended, socket } = await silent(path);
    socket.write(`${line}\n`);
    return await ended;
}

// value: the line that asks the status, with blanks in it to the size given.
export function padded(size: number): string {
    return `{"call":"engine.status",${' '.repeat(size - status.length)}"input":{}}`;
}

// value: how a read ended.
export async function settled(read: Promise<unknown> | undefined): Promise<string> {
    try {
        await read;
        return 'read';
    } catch {
        return 'refused';
    }
}

// value: a connection a proof sends the bytes of, whose reader leaves `waits` bytes of what is written unread.
export function wired(waits = 0): {
    readonly closed: () => boolean;
    readonly connection: Connection;
    readonly cut: () => boolean;
    readonly send: (chunk: Uint8Array | undefined) => void;
    readonly wrote: () => string;
} {
    const sent: (Uint8Array | undefined)[] = [];
    let reading: ((chunk: Uint8Array | undefined) => void) | undefined;
    let ended = '';
    let written = '';
    return {
        closed: () => ended === 'closed',
        connection: {
            close: () => {
                ended ||= 'closed';
            },
            cut: () => {
                ended = 'cut';
            },
            raw: {},
            settled: async () => {
                await Promise.resolve();
            },
            read: async () => {
                if (sent.length > 0) {
                    return sent.shift();
                }
                const { promise, resolve } = Promise.withResolvers<Uint8Array | undefined>();
                reading = resolve;
                return await promise;
            },
            waiting: () => (ended === 'cut' || written === '' ? 0 : waits),
            write: (bytes) => {
                written += new TextDecoder().decode(bytes);
            },
        },
        cut: () => ended === 'cut',
        send: (chunk) => {
            const told = reading;
            reading = undefined;
            if (told === undefined) {
                sent.push(chunk);
            } else {
                told(chunk);
            }
        },
        wrote: () => written,
    };
}

// value: an engine's socket served within a share, each connection of the process `whose` names when it is accepted.
export async function serving<T>(
    share: Share,
    whose: () => number,
    proof: (path: string, log: () => string) => Promise<T>,
    call: Handler = open,
): Promise<T> {
    const g = await grounded();
    process.chdir(g.p.state);
    const bound = await g.p.bound(g.folder);
    if ('refused' in bound) {
        throw bound.refused;
    }
    const log = kept();
    const [context, cancel] = withCancel(background());
    const peer: Peer = async () => await Promise.resolve({ pid: whose(), value: user });
    const ended = serve(context, bound.listener, {
        calls: [call],
        log,
        now: () => g.local.now(),
        peer,
        share,
        user,
    });
    try {
        return await proof(g.p.socket(), log.lines);
    } finally {
        cancel();
        await ended;
        await unbound(g.folder, bound.listener, bound.made);
        await g.folder.close();
    }
}

// value: what a program reads that asks once more while three answers of 700 KiB wait unread, and what the log says.
export async function unread(
    share: Share,
): Promise<{ readonly log: string; readonly next: string }> {
    return await serving(
        share,
        () => 7,
        async (path, log) => {
            const next = await aborting(path, async () => await whole(path, status));
            return { log: log(), next };
        },
        large,
    );
}
