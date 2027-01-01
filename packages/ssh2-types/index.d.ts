// value: the surface of `ssh2` 1.17.0 the link and its harness use, with what `ssh2@1.17.0.patch` adds: a client's
// `channel(type)`, a connection's `channel` event, and a server host key whose `sign` answers by a Promise.
declare module 'ssh2' {
    import type { Duplex, Readable } from 'node:stream';

    export interface Algorithms {
        cipher: string[];
        compress: string[];
        hmac: string[];
        kex: string[];
        serverHostKey: string[];
    }

    export interface Negotiated {
        cs: { cipher: string; compress: string; mac: string };
        kex: string;
        sc: { cipher: string; compress: string; mac: string };
        serverHostKey: string;
    }

    export interface ParsedKey {
        getPrivatePEM: () => null | string;
        getPublicSSH: () => Buffer;
        sign: (data: Buffer, algorithm?: string) => Buffer | Error | Promise<Buffer>;
        type: string;
        verify: (data: Buffer, signature: Buffer, algorithm?: string) => boolean | Error;
    }

    export interface Signer {
        getIdentities: (callback: (error: Error | null, keys?: ParsedKey[]) => void) => void;
        sign: (
            key: ParsedKey,
            data: Buffer,
            options: { hash?: string },
            callback: (error: Error | null, signature?: Buffer) => void,
        ) => void;
    }
    export const BaseAgent: new () => Signer;

    export interface Channel extends Duplex {
        close: () => void;
        signal: (name: string) => void;
        stderr: Readable;
    }

    export type ChannelError = Error & { reason?: number };

    export type AuthStep =
        | { agent: Signer; type: 'agent'; username: string }
        | { key: string; type: 'publickey'; username: string };

    export interface ClientConfig {
        algorithms: Algorithms;
        authHandler: AuthStep[];
        debug?: (line: string) => void;
        host?: string;
        hostVerifier: (key: Buffer) => boolean;
        ident?: string;
        keepaliveCountMax?: number;
        keepaliveInterval?: number;
        port?: number;
        readyTimeout: number;
        sock?: Duplex;
        username: string;
    }

    export interface ClientEvents {
        close: () => void;
        error: (error: Error & { level?: string }) => void;
        handshake: (negotiated: Negotiated) => void;
        ready: () => void;
        'unix connection': (
            asked: { socketPath: string },
            accept: () => Channel,
            reject: () => void,
        ) => void;
    }

    export interface Dialer {
        channel: (
            type: string,
            callback: (error: ChannelError | undefined, channel: Channel) => void,
        ) => Dialer;
        connect: (config: ClientConfig) => Dialer;
        end: () => Dialer;
        exec: (
            command: string,
            callback: (error: Error | undefined, channel: Channel) => void,
        ) => Dialer;
        forwardIn: (
            ...asked: [
                address: string,
                port: number,
                callback: (error: Error | undefined, port: number) => void,
            ]
        ) => Dialer;
        forwardOut: (
            ...asked: [
                source: string,
                sourcePort: number,
                destination: string,
                destinationPort: number,
                callback: (error: ChannelError | undefined, channel: Channel) => void,
            ]
        ) => Dialer;
        on: <Event extends keyof ClientEvents>(
            event: Event,
            listener: ClientEvents[Event],
        ) => Dialer;
        openssh_forwardInStreamLocal: (
            path: string,
            callback: (error: Error | undefined) => void,
        ) => Dialer;
    }
    export const Client: new () => Dialer;

    export interface PublicKeyContext {
        accept: () => void;
        blob?: Buffer;
        hashAlgo?: string;
        key: { algo: string; data: Buffer };
        method: 'publickey';
        reject: (methods?: string[], partial?: boolean) => void;
        signature?: Buffer;
        username: string;
    }

    export interface OtherContext {
        accept: () => void;
        method: 'hostbased' | 'keyboard-interactive' | 'none' | 'password';
        reject: (methods?: string[], partial?: boolean) => void;
        username: string;
    }

    export interface ConnectionEvents {
        authentication: (context: OtherContext | PublicKeyContext) => void;
        channel: (type: string, accept: () => Channel, refuse: (code?: number) => void) => void;
        close: () => void;
        error: (error: Error) => void;
        handshake: (negotiated: Negotiated) => void;
        ready: () => void;
        request: (accept: unknown, reject: (() => void) | undefined, name: string) => void;
        session: (accept: () => Session) => void;
    }

    export interface Ran extends Channel {
        exit: (status: number) => void;
    }

    export interface Session {
        on: (
            event: 'exec',
            listener: (accept: () => Ran, reject: () => void, asked: { command: string }) => void,
        ) => Session;
    }

    export interface Connection {
        end: () => Connection;
        on: <Event extends keyof ConnectionEvents>(
            event: Event,
            listener: ConnectionEvents[Event],
        ) => Connection;
    }

    export interface ServerConfig {
        algorithms: Algorithms;
        debug?: (line: string) => void;
        hostKeys: { key: ParsedKey }[];
        keepaliveCountMax?: number;
        keepaliveInterval?: number;
        ident: string;
    }

    export interface Listener {
        close: () => Listener;
        injectSocket: (socket: Duplex) => void;
        on: (event: 'connection', listener: (connection: Connection) => void) => Listener;
    }
    export const Server: new (config: ServerConfig) => Listener;

    export interface AgentWire extends Duplex {
        getIdentitiesReply: (request: unknown, keys: ParsedKey[]) => void;
        signReply: (request: unknown, signature: Buffer) => void;
    }
    export const AgentProtocol: new (client: boolean) => AgentWire;

    export const utils: {
        parseKey: (data: Buffer | string) => Error | ParsedKey | ParsedKey[];
    };
}

declare module 'ssh2/lib/protocol/constants.js' {
    export const SUPPORTED_CIPHER: string[];
    export const SUPPORTED_KEX: string[];
    export const SUPPORTED_MAC: string[];
    export const SUPPORTED_SERVER_HOST_KEY: string[];
    export const curve25519Supported: boolean;
    export const eddsaSupported: boolean;
}

declare module 'ssh2/lib/protocol/crypto.js' {
    export const bindingAvailable: boolean;
}
