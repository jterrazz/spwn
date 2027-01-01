import type { Socket } from 'node:net';

import { background } from '../../../../kernel/confirmation/context.ts';
import { hostKey } from '../../internal/infrastructure/door/__tests__/support/held.ts';
import { marshal, Reader, text } from '../../internal/infrastructure/door/ssh.ts';
import { AgentClient } from './client.ts';
import { bytesOf, connection, newMacOf } from './linktest.ts';
import type { Mac } from './linktest.ts';

// value: OpenSSH's binding: host key, session id, the host key's signature over it, and whether it is forwarded.
export function binding(
    host: ReturnType<typeof hostKey>,
    session: Buffer,
    forwarded: boolean,
    signed = session,
): Buffer {
    return Buffer.concat([
        marshal(host.blob, session, host.sign(signed)),
        Buffer.from([forwarded ? 1 : 0]),
    ]);
}

// value: the RFC 4252 publickey login of a key, for a session, as a client asks an agent to sign it, and the login
// OpenSSH 8.9 and later asks once the server offers it, bound to the host key named.
export function login(session: Buffer, blob: Buffer, host?: Buffer, user = 'admin'): Buffer {
    const method = host === undefined ? 'publickey' : 'publickey-hostbound-v00@openssh.com';
    return Buffer.concat([
        text(session),
        Buffer.from([50]),
        marshal(user, 'ssh-connection', method),
        Buffer.from([1]),
        marshal('ecdsa-sha2-nistp256', blob, ...(host === undefined ? [] : [host])),
    ]);
}

export const guestKey = hostKey();
export const stranger = hostKey();
export const session = Buffer.from('the session of this login');
export const other = Buffer.from('another session');
export const sessionBind = 'session-bind@openssh.com';
export const pinned = (): Buffer => binding(guestKey, session, false);
export const plain = (blob: Buffer): Buffer => login(session, blob);

// value: whether a session a pinned guest opened with this signature still stands.
type Stands = (signature: Uint8Array, signing: boolean) => boolean;

// value: the agent of a Mac served over one end of a connection, which is closed once the agent has answered.
async function served(mac: Mac, far: Socket, stands: Stands, user?: string): Promise<void> {
    try {
        await mac.link.agent(background(), bytesOf(far), {
            pinned: async (_context, line, signature, signing) =>
                await Promise.resolve(line === guestKey.line && stands(signature, signing)),
            ...(user === undefined ? {} : { user }),
        });
    } finally {
        far.destroy();
    }
}

// value: the signature a binding writes, after its host key and its session.
export function signatureOf(bound: Buffer): Buffer {
    const read = new Reader(bound);
    read.text();
    read.text();
    return Buffer.from(read.text() ?? []);
}

// value: an agent of this Mac's device key, which pins `guestKey` alone, a client connected to it, and the blob of the
// device key.
export async function opened(
    stands: Stands = () => true,
    user?: string,
): Promise<{ blob: Buffer; client: AgentClient; mac: Mac; near: Socket }> {
    const mac = await newMacOf('studio', '0.42.0');
    const [near, far] = await connection();
    void served(mac, far, stands, user);
    return {
        blob: Buffer.from(mac.line.split(' ')[1] ?? '', 'base64'),
        client: new AgentClient(near),
        mac,
        near,
    };
}
