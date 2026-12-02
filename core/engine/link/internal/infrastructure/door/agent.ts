import { createPublicKey, verify } from 'node:crypto';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { next } from './bytes.ts';
import type { Bytes } from './bytes.ts';
import { signer, sshSignature } from './key.ts';
import type { Key } from './key.ts';
import { lineOf, marshal, Reader, text, typeOf, uint32 } from './ssh.ts';
import { most } from './wire.ts';

// value: the agent's messages (draft-miller-ssh-agent), by their bytes.
const message = {
    extension: 27,
    extensionFailure: 28,
    failure: 5,
    identitiesAnswer: 12,
    removeAllV1: 9,
    requestIdentities: 11,
    requestV1Identities: 1,
    signRequest: 13,
    signResponse: 14,
    success: 6,
    v1IdentitiesAnswer: 2,
} as const;

// value: the comment the device key carries in the agent's list.
const agentComment = 'spwn device key';
// value: the extension OpenSSH sends to bind an agent connection to the session it signs for (PROTOCOL.agent).
const sessionBind = 'session-bind@openssh.com';
// value: the method of a publickey login bound to the host, which OpenSSH 8.9 and later asks an agent to sign once the
// server offers it: the RFC 4252 login, the host key it was bound to last (PROTOCOL, "publickey-hostbound").
const hostbound = 'publickey-hostbound-v00@openssh.com';
// value: the userauth request's byte, SSH_MSG_USERAUTH_REQUEST (RFC 4252).
const userAuthRequest = 50;

// value: a session a connection was bound to, and the host key that signed it, as the wire writes it.
type Bound = { readonly host: Buffer; readonly session: Buffer };

function ed25519Verifies(host: Buffer, data: Buffer, signature: Buffer): boolean {
    const key = new Reader(host);
    const signed = new Reader(signature);
    const type = key.text()?.toString();
    const point = key.text();
    const format = signed.text()?.toString();
    const blob = signed.text();
    if (
        type !== 'ssh-ed25519' ||
        point?.length !== 32 ||
        key.left() !== 0 ||
        format !== type ||
        blob === undefined ||
        signed.left() !== 0
    ) {
        return false;
    }
    const publicKey = createPublicKey({
        format: 'jwk',
        key: { crv: 'Ed25519', kty: 'OKP', x: point.toString('base64url') },
    });
    return verify(null, data, publicKey, blob);
}

type Login = { readonly host: Buffer | undefined; readonly session: Buffer };

// value: the session a message is the publickey login of `own` for, signed, to `ssh-connection`, and the host key it
// names when it is bound to the host, none for the RFC 4252 login; undefined when it is any other message.
function loginFor(own: Buffer, data: Buffer): Login | undefined {
    const read = new Reader(data);
    const session = read.text();
    if (session === undefined || session.length === 0 || read.byte() !== userAuthRequest) {
        return undefined;
    }
    const request = requestOf(read);
    if (
        request?.service !== 'ssh-connection' ||
        request.signed !== 1 ||
        !request.blob.equals(own)
    ) {
        return undefined;
    }
    const host = hostOf(read, request.method);
    if (host === false || read.left() !== 0) {
        return undefined;
    }
    return { host, session };
}

// value: the host key a login names after its key: none for the RFC 4252 login, the key for one bound to the host,
// and false when the method is neither or the bound login names no key.
function hostOf(read: Reader, method: string): Buffer | false | undefined {
    if (method === 'publickey') {
        return undefined;
    }
    const host = method === hostbound ? read.text() : undefined;
    return host !== undefined && host.length > 0 ? host : false;
}

type Request = {
    readonly blob: Buffer;
    readonly method: string;
    readonly service: string;
    readonly signed: number;
};

// value: the fields of a userauth request after its byte, none when one is missing.
function requestOf(read: Reader): Request | undefined {
    const [user, service, method] = [read.text(), read.text(), read.text()];
    const signed = read.byte();
    const [algorithm, blob] = [read.text(), read.text()];
    if (user === undefined || algorithm === undefined) {
        return undefined;
    }
    if (
        service === undefined ||
        method === undefined ||
        signed === undefined ||
        blob === undefined
    ) {
        return undefined;
    }
    return { blob, method: method.toString(), service: service.toString(), signed };
}

const failed = Buffer.from([message.failure]);

// invariant: the agent holds one key, this Mac's device key, and relays nothing: it never dials another agent, and no
// key is added, removed, locked or listed as a signer through it. It signs only the RFC 4252 publickey login of that
// key, and its login bound to the host, and only on a connection bound by `session-bind@openssh.com` to a session
// whose host key signed the binding, is an ed25519 key `pinned` says is the host key of a machine of this Mac, and is
// not forwarded; the login must be for a session the connection was bound to, and a login bound to the host must name
// the host key that session was bound by. A binding refused, for any of these, leaves the connection signing nothing
// more. So a process of this Mac's user can have it sign a login to a guest of this Mac alone, and a guest's forwarded
// agent signs nothing.
class Keyring {
    readonly #bound: Bound[] = [];
    readonly #context: Context;
    readonly #key: Key;
    readonly #pinned: (context: Context, hostKey: string) => Promise<boolean>;
    #refused = false;

    constructor(
        context: Context,
        key: Key,
        pinned: (context: Context, hostKey: string) => Promise<boolean>,
    ) {
        this.#context = context;
        this.#key = key;
        this.#pinned = pinned;
    }

    async answer(request: Buffer): Promise<Buffer> {
        switch (request[0]) {
            case message.requestV1Identities: {
                return Buffer.concat([Buffer.from([message.v1IdentitiesAnswer]), uint32(0)]);
            }
            case message.removeAllV1: {
                return Buffer.from([message.success]);
            }
            case message.requestIdentities: {
                const own = await signer(this.#context, this.#key);
                return Buffer.concat([
                    Buffer.from([message.identitiesAnswer]),
                    uint32(1),
                    text(own.blob),
                    text(agentComment),
                ]);
            }
            case message.signRequest: {
                return await this.#sign(request.subarray(1));
            }
            case message.extension: {
                return await this.#extension(request.subarray(1));
            }
            default: {
                return failed;
            }
        }
    }

    async #sign(body: Buffer): Promise<Buffer> {
        const read = new Reader(body);
        const [blob, data, flags] = [read.text(), read.text(), read.uint32()];
        if (blob === undefined || data === undefined || flags === undefined || read.left() !== 0) {
            return failed;
        }
        const own = await signer(this.#context, this.#key);
        if (!blob.equals(own.blob) || this.#refused || this.#bound.length === 0) {
            return failed;
        }
        const login = loginFor(own.blob, data);
        const bound = this.#bound.some(
            (one) =>
                login !== undefined &&
                one.session.equals(login.session) &&
                (login.host === undefined || one.host.equals(login.host)),
        );
        if (!bound) {
            return failed;
        }
        const signature = sshSignature(await own.sign(data));
        return Buffer.concat([Buffer.from([message.signResponse]), text(signature)]);
    }

    // invariant: a binding is kept only once the host key's signature over the session id verifies, the binding is
    // not forwarded, and the host key is pinned for a machine of this Mac; any other extension is unsupported. A
    // binding refused is kept as the connection's refusal.
    async #extension(body: Buffer): Promise<Buffer> {
        const read = new Reader(body);
        const kind = read.text()?.toString();
        if (kind !== sessionBind) {
            return failed;
        }
        const bound = await this.#bind(body.subarray(4 + sessionBind.length));
        if (bound === undefined) {
            this.#refused = true;
            return Buffer.from([message.extensionFailure]);
        }
        this.#bound.push(bound);
        return Buffer.from([message.success]);
    }

    async #bind(contents: Buffer): Promise<Bound | undefined> {
        const read = new Reader(contents);
        const [host, session, signature, forwarding] = [
            read.text(),
            read.text(),
            read.text(),
            read.byte(),
        ];
        if (
            host === undefined ||
            session === undefined ||
            signature === undefined ||
            forwarding === undefined
        ) {
            return undefined;
        }
        if (
            read.left() !== 0 ||
            forwarding !== 0 ||
            typeOf(host) !== 'ssh-ed25519' ||
            session.length === 0
        ) {
            return undefined;
        }
        if (
            !ed25519Verifies(host, session, signature) ||
            !(await this.#pinned(this.#context, lineOf(host)))
        ) {
            return undefined;
        }
        return { host: Buffer.from(host), session: Buffer.from(session) };
    }
}

// invariant: one connection of the agent is served, each request read whole and answered in order; a request past
// 16 MiB, or of no bytes, ends the agent's answers on it; a request the agent cannot answer is its failure, never the
// engine's. It ends with the connection or the context, and answers once it has.
export async function agent(
    context: Context,
    connection: Bytes,
    key: Key,
    pinned: (context: Context, hostKey: string) => Promise<boolean>,
): Promise<void> {
    const keyring = new Keyring(context, key, pinned);
    const { promise: ended, resolve: end } = Promise.withResolvers<undefined>();
    const cut = (): void => {
        end(undefined);
    };
    context.signal.addEventListener('abort', cut, { once: true });
    if (context.signal.aborted) {
        cut();
    }
    let held = Buffer.alloc(0);
    try {
        for (
            let bytes = await next(connection, ended);
            bytes !== undefined;
            bytes = await next(connection, ended)
        ) {
            held = Buffer.concat([held, bytes]);
            while (held.length >= 4) {
                const size = held.readUInt32BE(0);
                if (size > most || size === 0) {
                    return;
                }
                if (held.length < 4 + size) {
                    break;
                }
                const request = held.subarray(4, 4 + size);
                held = held.subarray(4 + size);
                const reply = await keyring.answer(request).catch(() => failed);
                connection.write(marshal(reply));
            }
        }
    } finally {
        context.signal.removeEventListener('abort', cut);
    }
}
