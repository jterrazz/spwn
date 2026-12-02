import { createPublicKey, verify } from 'node:crypto';
import type { Duplex } from 'node:stream';

import { sshSignature } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import { bufferOf, lineOf, marshal, Reader, text, typeOf, uint32 } from './wire.ts';

const message = {
    addConstrained: 25,
    addIdentity: 17,
    extension: 27,
    extensionFailure: 28,
    failure: 5,
    identitiesAnswer: 12,
    lock: 22,
    removeAll: 19,
    removeAllV1: 9,
    removeIdentity: 18,
    requestIdentities: 11,
    requestV1Identities: 1,
    signRequest: 13,
    signResponse: 14,
    success: 6,
    unlock: 23,
    v1IdentitiesAnswer: 2,
} as const;

const most = 16 * 2 ** 20;
const comment = 'spwn device key';
const sessionBind = 'session-bind@openssh.com';
const hostbound = 'publickey-hostbound-v00@openssh.com';
const userAuthRequest = 50;

interface Bound {
    host: Buffer;
    session: Buffer;
}

const ed25519Verifies = (host: Buffer, data: Buffer, signature: Buffer): boolean => {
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
        blob === undefined
    ) {
        return false;
    }
    const publicKey = createPublicKey({
        format: 'jwk',
        key: { crv: 'Ed25519', kty: 'OKP', x: point.toString('base64url') },
    });
    return verify(null, data, publicKey, blob);
};

// value: the session a message is the publickey login of `own` for, and the host key it names when it is bound to the
// host; undefined when it is any other message (`agent.go:179-213`).
interface Login {
    host: Buffer | undefined;
    session: Buffer;
}

interface Fields {
    blob: Buffer;
    method: string;
    read: Reader;
    service: string;
    session: Buffer;
    signed: number;
}

const fieldsOf = (data: Buffer): Fields | undefined => {
    const read = new Reader(data);
    const session = read.text();
    if (session === undefined || session.length === 0 || read.byte() !== userAuthRequest) {
        return undefined;
    }
    const [user, service, method] = [read.text(), read.text(), read.text()];
    const signed = read.byte();
    const [algorithm, blob] = [read.text(), read.text()];
    if (
        user === undefined ||
        service === undefined ||
        method === undefined ||
        signed === undefined ||
        algorithm === undefined ||
        blob === undefined
    ) {
        return undefined;
    }
    return { blob, method: method.toString(), read, service: service.toString(), session, signed };
};

const loginFor = (own: Buffer, data: Buffer): Login | undefined => {
    const fields = fieldsOf(data);
    if (fields === undefined) {
        return undefined;
    }
    const bound = fields.method === hostbound;
    if (!bound && fields.method !== 'publickey') {
        return undefined;
    }
    const host = bound ? fields.read.text() : undefined;
    if (bound && (host === undefined || host.length === 0)) {
        return undefined;
    }
    if (
        fields.read.left() !== 0 ||
        fields.service !== 'ssh-connection' ||
        fields.signed !== 1 ||
        !fields.blob.equals(own)
    ) {
        return undefined;
    }
    return { host, session: fields.session };
};

// invariant: the agent of `agent.go:34-50`, written on the agent's own wire, since ssh2's `AgentProtocol` answers
// every extension, `session-bind@openssh.com` among them, with a failure it never shows its caller
// (`lib/agent.js:739-743`): it holds the device key alone, relays nothing, and signs only the publickey login of that
// key, and its login bound to the host, on a connection bound to a session whose ed25519 host key signed the binding,
// is pinned and is not forwarded; a binding refused leaves the connection signing nothing more.
export class Keyring {
    readonly #bound: Bound[] = [];
    readonly #key: DeviceKey;
    readonly #pinned: (line: string) => boolean;
    #refused: string | undefined;

    constructor(key: DeviceKey, pinned: (line: string) => boolean) {
        this.#key = key;
        this.#pinned = pinned;
    }

    answer(request: Buffer): Buffer {
        switch (request[0]) {
            case message.requestV1Identities: {
                return Buffer.concat([Buffer.from([message.v1IdentitiesAnswer]), uint32(0)]);
            }
            case message.removeAllV1: {
                return Buffer.from([message.success]);
            }
            case message.requestIdentities: {
                return Buffer.concat([
                    Buffer.from([message.identitiesAnswer]),
                    uint32(1),
                    text(this.#key.blob),
                    text(comment),
                ]);
            }
            case message.signRequest: {
                return this.#sign(request.subarray(1));
            }
            case message.extension: {
                return this.#extension(request.subarray(1));
            }
            default: {
                return Buffer.from([message.failure]);
            }
        }
    }

    #sign(body: Buffer): Buffer {
        const read = new Reader(body);
        const [blob, data, flags] = [read.text(), read.text(), read.uint32()];
        if (blob === undefined || data === undefined || flags === undefined || read.left() !== 0) {
            return Buffer.from([message.failure]);
        }
        if (
            !blob.equals(this.#key.blob) ||
            this.#refused !== undefined ||
            this.#bound.length === 0
        ) {
            return Buffer.from([message.failure]);
        }
        const login = loginFor(this.#key.blob, data);
        const bound = this.#bound.some(
            (b) =>
                login !== undefined &&
                b.session.equals(login.session) &&
                (login.host === undefined || b.host.equals(login.host)),
        );
        if (!bound) {
            return Buffer.from([message.failure]);
        }
        const signature = sshSignature(this.#key.sign(data));
        return Buffer.concat([Buffer.from([message.signResponse]), text(signature)]);
    }

    #extension(body: Buffer): Buffer {
        const read = new Reader(body);
        const kind = read.text()?.toString();
        if (kind !== sessionBind) {
            return Buffer.from([message.failure]);
        }
        const bound = this.#bind(body.subarray(4 + sessionBind.length));
        if (bound === undefined) {
            this.#refused ??= 'refused';
            return Buffer.from([message.extensionFailure]);
        }
        this.#bound.push(bound);
        return Buffer.from([message.success]);
    }

    #bind(contents: Buffer): Bound | undefined {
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
        if (!ed25519Verifies(host, session, signature) || !this.#pinned(lineOf(host))) {
            return undefined;
        }
        return { host: Buffer.from(host), session: Buffer.from(session) };
    }
}

// value: one connection of the agent served: each request read whole, answered in order; a request past 16 MiB ends
// the connection, as x/crypto's `ServeAgent` does.
export const serveAgent = async (
    stream: Duplex,
    key: DeviceKey,
    pinned: (line: string) => boolean,
): Promise<void> => {
    try {
        await answered(stream, new Keyring(key, pinned));
    } catch {
        stream.destroy();
    }
};

const answered = async (stream: Duplex, keyring: Keyring): Promise<void> => {
    let held = Buffer.alloc(0);
    for await (const chunk of stream) {
        held = Buffer.concat([held, bufferOf(chunk)]);
        while (held.length >= 4) {
            const size = held.readUInt32BE(0);
            if (size > most || size === 0) {
                stream.destroy();
                return;
            }
            if (held.length < 4 + size) {
                break;
            }
            const reply = keyring.answer(held.subarray(4, 4 + size));
            held = held.subarray(4 + size);
            stream.write(marshal(reply));
        }
    }
};
