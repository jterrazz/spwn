import { Reader, typeOf } from './ssh.ts';

// value: the method of a publickey login bound to the host, which OpenSSH 8.9 and later asks an agent to sign once the
// server offers it: the RFC 4252 login, the host key it was bound to last (PROTOCOL, "publickey-hostbound").
const hostbound = 'publickey-hostbound-v00@openssh.com';
// value: the userauth request's byte, SSH_MSG_USERAUTH_REQUEST (RFC 4252).
const userAuthRequest = 50;

type Login = {
    readonly algorithm: string;
    readonly host: Buffer | undefined;
    readonly session: Buffer;
    readonly user: string;
};

// value: the session a message is the publickey login of `own` for, signed, to `ssh-connection`, and the host key it
// names when it is bound to the host, none for the RFC 4252 login; undefined when it is any other message.
export function loginFor(own: Buffer, data: Buffer): Login | undefined {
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
    return { algorithm: request.algorithm, host, session, user: request.user };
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

// invariant: whoever holds both ends of a session writes any session id under the signature of a host of theirs, so
// neither the binding nor the signature seen says which host a login opens. The host key in the signed login does: a
// server refuses one that names another key than its own, and the method is signed too, so it is never read as plain.
export function names(login: Login, user: string | undefined, own: Buffer): boolean {
    return (
        user === undefined ||
        (login.host !== undefined && login.user === user && login.algorithm === typeOf(own))
    );
}

type Request = {
    readonly algorithm: string;
    readonly blob: Buffer;
    readonly method: string;
    readonly service: string;
    readonly signed: number;
    readonly user: string;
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
    return {
        algorithm: algorithm.toString(),
        blob,
        method: method.toString(),
        service: service.toString(),
        signed,
        user: user.toString(),
    };
}
