import { createPublicKey, verify } from 'node:crypto';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { next } from './bytes.ts';
import type { Bytes } from './bytes.ts';
import { signer, sshSignature } from './key.ts';
import type { Key } from './key.ts';
import { loginFor, names } from './login.ts';
import { refused, Requests } from './requests.ts';
import { lineOf, marshal, Reader, text, typeOf, uint32 } from './ssh.ts';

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
// value: a session a connection was bound to, the host key that signed it, and its signature, as the wire writes them.
type Bound = { readonly host: Buffer; readonly session: Buffer; readonly signature: Buffer };

// value: whether the agent may sign for a host key, its line `ssh-ed25519` then its key, in the session that host opened
// with this signature; asked as a session is bound, then with `signing` as its login is about to be signed.
type Pinned = (
    context: Context,
    hostKey: string,
    signature: Uint8Array,
    signing: boolean,
) => Promise<boolean>;

// value: what an agent signs by: the host keys it may sign for, and, for one who asks that holds more than one end of a
// session, as a machine may, the one user a login may name. With a user, a login is signed only when it is bound to
// the host.
export type Trusting = { readonly pinned: Pinned; readonly user?: string };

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

const failed = Buffer.from([message.failure]);

// invariant: the agent holds one key, this Mac's device key, and relays nothing: it never dials another agent, and no
// key is added, removed, locked or listed as a signer through it. It signs only the RFC 4252 publickey login of that
// key, and its login bound to the host, and only on a connection bound by `session-bind@openssh.com` to a session
// whose host key signed the binding, is an ed25519 key `pinned` says is the host key of a machine of this Mac, and is
// not forwarded; the login must be for a session the connection was bound to, and a login bound to the host must name
// the host key that session was bound by. `pinned` is asked again at each signature, so what stopped standing since the
// binding signs nothing. A binding refused, for any of these, leaves the connection signing nothing
// more. So the owner's ssh has it sign a login to a guest of this Mac alone, and a guest's forwarded agent signs nothing.
// A plain login says no host, so one who is root in a guest and runs a program of this Mac's user could have one signed
// for another server that trusts this key: a machine that asks is signed only logins that name their host (`names`).
class Keyring {
    readonly #bound: Bound[] = [];
    readonly #context: Context;
    readonly #key: Key;
    #refused = false;
    readonly #trusting: Trusting;

    constructor(context: Context, key: Key, trusting: Trusting) {
        this.#context = context;
        this.#key = key;
        this.#trusting = trusting;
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
        const bound = this.#bound.find(
            (one) =>
                login !== undefined &&
                names(login, this.#trusting.user, own.blob) &&
                one.session.equals(login.session) &&
                (login.host === undefined || one.host.equals(login.host)),
        );
        if (bound === undefined || !(await this.#allowed(bound, true))) {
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
        const bound = {
            host: Buffer.from(host),
            session: Buffer.from(session),
            signature: Buffer.from(signature),
        };
        return ed25519Verifies(host, session, signature) && (await this.#allowed(bound, false))
            ? bound
            : undefined;
    }

    async #allowed({ host, signature }: Bound, signing: boolean): Promise<boolean> {
        return await this.#trusting.pinned(this.#context, lineOf(host), signature, signing);
    }
}

// invariant: one connection of the agent is served, each request read whole and answered in order; a request past
// 16 MiB, or of no bytes, ends the agent's answers on it; a request the agent cannot answer is its failure, never the
// engine's. It ends with the connection or the context, and answers once it has.
export async function agent(
    context: Context,
    connection: Bytes,
    key: Key,
    trusting: Trusting,
): Promise<void> {
    const keyring = new Keyring(context, key, trusting);
    const held = new Requests();
    for (
        let bytes = await next(connection, context.signal);
        bytes !== undefined;
        bytes = await next(connection, context.signal)
    ) {
        held.add(bytes);
        for (let request = held.next(); request !== undefined; request = held.next()) {
            if (request === refused) {
                return;
            }
            const reply = await keyring.answer(request).catch(() => failed);
            connection.write(marshal(reply));
        }
    }
}
