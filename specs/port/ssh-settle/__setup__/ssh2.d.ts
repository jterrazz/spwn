// value: the surface of `ssh2` 1.17.0 the harness uses, with the two names `ssh2@1.17.0.patch` adds: a client's
// `channel(type)` and a connection's `channel` event, which ssh2 as published has neither of.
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
        getPrivatePEM(): null | string;
        getPublicSSH(): Buffer;
        sign(data: Buffer, algorithm?: string): Buffer | Error;
        type: string;
        verify(data: Buffer, signature: Buffer, algorithm?: string): boolean | Error;
    }

    export class BaseAgent {
        getIdentities(callback: (error: Error | null, keys?: ParsedKey[]) => void): void;
        sign(
            key: ParsedKey,
            data: Buffer,
            options: { hash?: string },
            callback: (error: Error | null, signature?: Buffer) => void,
        ): void;
    }

    export interface Channel extends Duplex {
        close(): void;
        signal(name: string): void;
        stderr: Readable;
    }

    export type ChannelError = Error & { reason?: number };

    export interface ClientConfig {
        algorithms: Algorithms;
        authHandler: (
            | { agent: BaseAgent; type: 'agent'; username: string }
            | { key: string; type: 'publickey'; username: string }
        )[];
        debug?: (line: string) => void;
        host?: string;
        hostVerifier: (key: Buffer) => boolean;
        ident?: string;
        port?: number;
        readyTimeout: number;
        sock?: Duplex;
        username: string;
    }

    export class Client {
        channel(
            type: string,
            callback: (error: ChannelError | undefined, channel: Channel) => void,
        ): this;
        connect(config: ClientConfig): this;
        end(): this;
        exec(command: string, callback: (error: Error | undefined, channel: Channel) => void): this;
        forwardOut(
            sourceAddress: string,
            sourcePort: number,
            destinationAddress: string,
            destinationPort: number,
            callback: (error: ChannelError | undefined, channel: Channel) => void,
        ): this;
        on(event: 'close' | 'ready', listener: () => void): this;
        on(event: 'error', listener: (error: Error & { level?: string }) => void): this;
        on(event: 'handshake', listener: (negotiated: Negotiated) => void): this;
    }

    export interface PublicKeyContext {
        accept(): void;
        blob?: Buffer;
        hashAlgo?: string;
        key: { algo: string; data: Buffer };
        method: 'publickey';
        reject(methods?: string[], partial?: boolean): void;
        signature?: Buffer;
        username: string;
    }

    export interface OtherContext {
        accept(): void;
        method: 'hostbased' | 'keyboard-interactive' | 'none' | 'password';
        reject(methods?: string[], partial?: boolean): void;
        username: string;
    }

    export class Connection {
        end(): this;
        on(
            event: 'authentication',
            listener: (context: OtherContext | PublicKeyContext) => void,
        ): this;
        on(
            event: 'channel',
            listener: (
                type: string,
                accept: () => Channel,
                refuse: (code?: number) => void,
            ) => void,
        ): this;
        on(event: 'close' | 'ready', listener: () => void): this;
        on(event: 'error', listener: (error: Error) => void): this;
        on(event: 'handshake', listener: (negotiated: Negotiated) => void): this;
        on(
            event: 'request',
            listener: (accept: unknown, reject: (() => void) | undefined, name: string) => void,
        ): this;
    }

    export interface ServerConfig {
        algorithms: Algorithms;
        hostKeys: { key: ParsedKey }[];
        ident: string;
    }

    export class Server {
        constructor(config: ServerConfig);
        close(): this;
        injectSocket(socket: Duplex): void;
        on(event: 'connection', listener: (connection: Connection) => void): this;
    }

    export class AgentProtocol extends Duplex {
        constructor(client: boolean);
        failureReply(request: unknown): void;
        getIdentitiesReply(request: unknown, keys: ParsedKey[]): void;
        on(event: 'identities', listener: (request: unknown) => void): this;
        on(event: 'sign', listener: (request: unknown, key: ParsedKey, data: Buffer) => void): this;
        on(event: string, listener: (...values: unknown[]) => void): this;
        signReply(request: unknown, signature: Buffer): void;
    }

    export const utils: {
        parseKey(data: Buffer | string): Error | ParsedKey | ParsedKey[];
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
