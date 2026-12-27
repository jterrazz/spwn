import { compose } from '@spwn/core/engine/link';
import type { Dialed, Link } from '@spwn/core/engine/link';
import type { Handler } from '@spwn/core/kernel/call/call';
import { of } from '@spwn/core/kernel/channel/channel';
import { background } from '@spwn/core/kernel/confirmation/context';
import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';
import { connect, createServer } from 'node:net';
import type { Socket } from 'node:net';

// value: a device key held in this process: its public line, its print, and a signature by it.
type Key = {
    readonly line: string;
    readonly print: string;
    readonly signs: (message: Uint8Array) => Uint8Array;
    readonly verifies: (message: Uint8Array, signature: Uint8Array) => boolean;
};

// value: a string of ssh's wire: its length on four bytes, then its bytes.
function worded(bytes: Uint8Array): Buffer {
    const size = Buffer.alloc(4);
    size.writeUInt32BE(bytes.length);
    return Buffer.concat([size, bytes]);
}

export function keyMade(): Key {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const { x = '', y = '' } = publicKey.export({ format: 'jwk' });
    const point = Buffer.concat([
        Buffer.of(4),
        Buffer.from(x, 'base64url'),
        Buffer.from(y, 'base64url'),
    ]);
    const type = 'ecdsa-sha2-nistp256';
    const blob = Buffer.concat(
        [Buffer.from(type), Buffer.from('nistp256'), point].map((one) => worded(one)),
    );
    const print = createHash('sha256').update(blob).digest('base64').replace(/[=]+$/u, '');
    return {
        line: `${type} ${blob.toString('base64')}`,
        print: `SHA256:${print}`,
        signs: (message) => sign('sha256', message, privateKey),
        verifies: (message, signature) => verify('sha256', message, publicKey, signature),
    };
}

// value: the link of one engine paired with one other, over the calls it answers, as its engine guards them.
export function linkOf(
    mine: Key,
    other: { readonly key: Key; readonly name: string },
    calls: readonly Handler[],
): Link {
    const row = { channels: [], fingerprint: other.key.print, name: other.name, paired: '' };
    return compose({
        build: { commit: '', version: '0.42.0' },
        calls,
        channels: of(
            calls.map((one) => one.meta()).filter((meta) => meta.far),
            [],
        ),
        named: async () => await Promise.resolve(row),
        own: async () => await Promise.resolve(mine.line),
        proves: (_line, message, signature) => other.key.verifies(message, signature),
        recognize: async () => await Promise.resolve(row),
        sign: async (_context, message) =>
            await Promise.resolve([mine.line, mine.signs(message)] as const),
    });
}

// invariant: the two ends of a connection on the loopback of this computer: its listener takes one and is closed
// whatever happened.
async function ends(): Promise<readonly [here: Socket, there: Socket]> {
    const server = createServer();
    try {
        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolve);
        });
        const address = server.address();
        const port = typeof address === 'object' && address !== null ? address.port : 0;
        const accepted = new Promise<Socket>((resolve) => {
            server.once('connection', resolve);
        });
        const here = connect(port, '127.0.0.1');
        const failed = new Promise<never>((_resolve, reject) => {
            here.once('error', reject);
        });
        return [here, await Promise.race([accepted, failed])];
    } finally {
        server.close();
    }
}

// value: one engine's link dialed to another's door, and what cuts the line. The keys are made in this process and
// written nowhere, and no ssh of the computer is asked.
export async function dialed(near: Link, door: Link, name: string): Promise<[Dialed, () => void]> {
    const [here, there] = await ends();
    void (async (): Promise<void> => {
        try {
            await door.answer(background(), there);
        } catch {
            return;
        }
    })();
    return [
        await near.through(background(), name, here),
        (): void => {
            here.destroy();
        },
    ];
}
