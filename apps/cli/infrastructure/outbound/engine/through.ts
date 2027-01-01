import { login } from '@spwn/core';
import { heardOf } from '@spwn/core/kernel/command/wire';
import { agent, pipe } from '@spwn/core/kernel/configuration/doorway';
import { door, program as typed } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { once } from 'node:events';
import { connect } from 'node:net';
import type { Socket } from 'node:net';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';

// value: the standard streams a session is carried between, and how long the Mac may take to say that it lets it.
type Given = {
    readonly err: { readonly write: (text: string) => void };
    readonly most?: number;
    readonly place: string;
    readonly stdin?: Readable;
    readonly stdout?: Writable;
};

type Run = {
    readonly do: (context: Context, words: readonly string[], gone?: Context) => Promise<number>;
};

const longest = 64 * 1024;
// value: the first OpenSSH whose login names the host it is for, the only login the Mac signs for a machine.
const naming = [8, 9] as const;

class TooOldError extends Error {
    override readonly name = 'TooOldError';
}
const newline = 0x0a;

// value: the first line a socket says; what came after it waits in the socket.
async function firstLine(socket: Socket): Promise<string> {
    const { promise, reject, resolve } = Promise.withResolvers<string>();
    let held = Buffer.alloc(0);
    const ended = (): void => {
        reject(new Error('the Mac of this machine closed the session'));
    };
    const heard = (chunk: Buffer): void => {
        held = Buffer.concat([held, chunk]);
        const end = held.indexOf(newline);
        if (end !== -1) {
            socket.pause();
            socket.off('data', heard);
            socket.unshift(held.subarray(end + 1));
            resolve(held.subarray(0, end).toString());
        } else if (held.length > longest) {
            ended();
        }
    };
    socket.on('data', heard);
    socket.once('error', reject);
    socket.once('close', ended);
    try {
        return await promise;
    } finally {
        socket.off('error', reject);
        socket.off('close', ended);
    }
}

// value: the next time a stream takes more bytes, or its end.
async function room(to: Writable): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const ready = (): void => {
        resolve(undefined);
    };
    to.once('drain', ready);
    to.once('close', ready);
    if (!to.destroyed) {
        await promise;
    }
    to.off('drain', ready);
    to.off('close', ready);
}

// value: every byte of one side written on the other, no more read before the other took what came, until either ends.
async function poured(from: AsyncIterable<unknown>, to: Writable): Promise<void> {
    for await (const chunk of from) {
        if (to.destroyed) {
            return;
        }
        if (chunk instanceof Uint8Array && !to.write(chunk)) {
            await room(to);
        }
    }
}

// value: what one end of a session says, unchanged; an end whose first words are those of an OpenSSH too old to name the
// host in its login is told so instead, since the Mac signs no other and its ssh would say no more than denied.
async function* spoken(from: Readable, whose: string): AsyncGenerator {
    let first = true;
    for await (const chunk of from) {
        const said = first && chunk instanceof Uint8Array ? chunk.subarray(0, 64) : [];
        const version = /^SSH-2\.0-OpenSSH_(?<major>\d+)\.(?<minor>\d+)/u.exec(
            Buffer.from(said).toString('latin1'),
        );
        first = false;
        const [major, minor] = [Number(version?.groups?.major), Number(version?.groups?.minor)];
        if (major < naming[0] || (major === naming[0] && minor < naming[1])) {
            throw new TooOldError(
                `${whose} has OpenSSH ${major}.${minor}, and a machine enters another with ${naming.join('.')} or later at both ends: update it there, or copy files with \`${typed} machines cp\``,
            );
        }
        yield chunk;
    }
}

// value: what this side sends, and its end; the other side's end is what ends a session.
async function sent(stdin: Readable, socket: Socket, err: Given['err']): Promise<void> {
    try {
        await poured(spoken(stdin, 'this machine'), socket);
    } catch (error) {
        if (error instanceof TooOldError) {
            err.write(`${error.message}\n`);
        }
    } finally {
        socket.end();
    }
}

// invariant: `internal pipe <machine>` is the ProxyCommand of the ssh a machine reaches another by: it says that name
// on the socket of its door, and carries the bytes between it and the standard streams once the Mac let it. No more is
// read of a side than the other takes, and nothing else is printed: a refusal goes to the stream of errors.
export async function carried(words: readonly string[], given: Given): Promise<number> {
    const { err, most = 30_000, place, stdin = process.stdin, stdout = process.stdout } = given;
    const socket = connect(join(place, door, pipe));
    const late = setTimeout(() => {
        socket.destroy(new Error('the Mac of this machine does not answer'));
    }, most);
    try {
        await once(socket, 'connect');
        socket.on('error', () => undefined);
        socket.write(`${words.join(' ')}\n`);
        const heard = heardOf(await firstLine(socket));
        clearTimeout(late);
        if (heard.kind === 'failure') {
            throw heard.failure;
        }
        const sending = sent(stdin, socket, err);
        await poured(spoken(socket, words.join(' ')), stdout);
        stdin.destroy();
        await sending;
        return 0;
    } catch (error) {
        err.write(`${error instanceof Error ? error.message : String(error)}\n`);
        return 1;
    } finally {
        clearTimeout(late);
        socket.destroy();
        stdin.destroy();
    }
}

// value: the words of the ssh that reaches another machine through the door of this one.
export function loginThrough(place: string, program: string): typeof login {
    const at = { agent: join(place, door, agent), program };
    return (reached, words, sitting) => login(reached, words, sitting, at);
}

// value: the run of a machine's own command line, which carries the sessions of its ssh beside every command.
export function carrying(run: Run, given: Given): Run {
    return {
        do: async (context, words, gone) =>
            words[0] === 'internal' && words[1] === 'pipe'
                ? await carried(words.slice(2), given)
                : await run.do(context, words, gone),
    };
}
