import type { Duplex } from 'node:stream';
import { Client } from 'ssh2';
import type { Channel, ChannelError, ClientConfig, Dialer, Negotiated } from 'ssh2';

import { reasonOf } from './checks.ts';
import type { DeviceKey } from './enclave.ts';
import {
    channelType,
    Enclave,
    frames,
    goLink,
    handshake,
    linkAlgorithms,
    written,
} from './link.ts';
import type { Frame, Reply } from './link.ts';
import { fingerprintOf, lineOf, typeOf } from './wire.ts';

export interface Way {
    readonly ask: (op: number, body: Buffer) => Promise<Reply>;
    readonly close: () => void;
    readonly line: string;
    readonly negotiated: () => Negotiated | undefined;
    readonly open: (type: string) => Promise<'opened' | number>;
}

const replyOf = (value: unknown): Reply => {
    if (typeof value !== 'object' || value === null) {
        throw new TypeError('the door answered with something that is no reply');
    }
    return {
        body:
            'body' in value && typeof value.body === 'string'
                ? Buffer.from(value.body, 'base64')
                : undefined,
        refused:
            'refused' in value && typeof value.refused === 'string' ? value.refused : undefined,
    };
};

// value: the next reply of a channel, read from the one frame reader the way holds for its life: leaving a
// `for await` over a stream destroys it, so a reader is never made per ask.
const readReply = async (replies: AsyncGenerator<Frame>): Promise<Reply> => {
    const next = await replies.next();
    if (next.done === true) {
        throw new Error('the channel ended before a reply');
    }
    if (next.value.op !== 0x72) {
        throw new Error('the door answered with something that is no reply');
    }
    const read: unknown = JSON.parse(next.value.body.toString());
    return replyOf(read);
};

const opened = async (client: Dialer, type: string): Promise<Channel> =>
    await new Promise((resolve, reject) => {
        const settle = (error: ChannelError | undefined, channel: Channel): void => {
            if (error === undefined) {
                resolve(channel);
                return;
            }
            reject(error);
        };
        if (type === 'direct-tcpip') {
            client.forwardOut('127.0.0.1', 1, '127.0.0.1', 2, settle);
            return;
        }
        client.channel(type, settle);
    });

export const connected = async (
    client: Dialer,
    config: ClientConfig,
): Promise<Negotiated | undefined> =>
    await new Promise((resolve, reject) => {
        let negotiated: Negotiated | undefined;
        client.on('handshake', (value) => {
            negotiated = value;
        });
        client.on('ready', () => {
            resolve(negotiated);
        });
        client.on('error', reject);
        client.connect(config);
    });

// invariant: a Mac is dialed only to the key this Mac paired (`dial.go:23-69`): the host key must be a P-256 key
// with the fingerprint given or the handshake is refused before this Mac's key signs; the login is the device key as
// `spwn`, within the handshake's limit; the one channel `link@spwn` is opened.
export const dial = async (sock: Duplex, key: DeviceKey, fingerprint: string): Promise<Way> => {
    const client = new Client();
    let answered = '';
    const negotiated = await connected(client, {
        algorithms: linkAlgorithms(goLink.deviceKey),
        authHandler: [{ agent: new Enclave(key), type: 'agent', username: 'spwn' }],
        hostVerifier: (blob) => {
            if (typeOf(blob) !== 'ecdsa-sha2-nistp256' || fingerprintOf(blob) !== fingerprint) {
                return false;
            }
            answered = lineOf(blob);
            return true;
        },
        readyTimeout: handshake,
        sock,
        username: 'spwn',
    });
    const channel = await opened(client, channelType);
    const replies = frames(channel);
    return {
        ask: async (op, body) => {
            channel.write(written(op, body));
            return await readReply(replies);
        },
        close: () => {
            client.end();
        },
        line: answered,
        negotiated: () => negotiated,
        open: async (type) => {
            try {
                const other = await opened(client, type);
                other.close();
                return 'opened';
            } catch (error) {
                return reasonOf(error);
            }
        },
    };
};
