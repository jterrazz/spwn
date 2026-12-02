import { generateKeyPairSync, sign } from 'node:crypto';
import { connect, createServer } from 'node:net';
import type { Socket } from 'node:net';
import { BaseAgent, Client, Server } from 'ssh2';
import type { Algorithms, ParsedKey } from 'ssh2';

import { messageOf, unsupported } from './checks.ts';
import { dial } from './dial.ts';
import { deviceKey } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import {
    channelType,
    goLink,
    hostKeyOf,
    linkAlgorithms,
    parsed,
    replyBytes,
    version,
} from './link.ts';
import { lineOf, marshal } from './wire.ts';
import type { Oracle } from './world.ts';

// value: what a peer saw of a handshake it began: it proved the link's keys, was refused, was hung up on once it had
// negotiated, or could not make the offer at all, since ssh2 on Bun does not have the algorithm it was asked to offer.
export type Outcome = 'hung-up' | 'proved' | 'refused' | 'unoffered';

export interface Attempt {
    readonly offered: number;
    readonly outcome: Outcome;
    readonly said: string;
}

export interface Listening {
    readonly close: () => void;
    readonly port: number;
}

export const listen = async (onSocket: (socket: Socket) => void): Promise<Listening> =>
    await new Promise((resolve) => {
        const server = createServer(onSocket);
        server.listen(0, '127.0.0.1', () => {
            const address = server.address();
            resolve({
                close: () => {
                    server.close();
                },
                port: typeof address === 'object' && address !== null ? address.port : 0,
            });
        });
    });

class Held extends BaseAgent {
    readonly #keys: DeviceKey[];

    constructor(keys: DeviceKey[]) {
        super();
        this.#keys = keys;
    }

    override getIdentities = (
        callback: (error: Error | null, keys?: ParsedKey[]) => void,
    ): void => {
        callback(
            null,
            this.#keys.map((key) => parsed(key.line)),
        );
    };

    override sign = (
        key: ParsedKey,
        data: Buffer,
        _options: { hash?: string },
        callback: (error: Error | null, signature?: Buffer) => void,
    ): void => {
        const held = this.#keys.find((each) => each.blob.equals(key.getPublicSSH()));
        callback(held === undefined ? new Error('not held') : null, held?.sign(data));
    };
}

// value: a peer that dials with the agent of the keys given, or with a private key file's text when it has one, and
// the lists given, every other list the link's.
export interface Peer {
    readonly keys: DeviceKey[];
    readonly login?: string;
}

const counted = (line: string): number =>
    line.includes('Client: Agent key #') && line.includes('failed') ? 1 : 0;

export const peerDial = async (
    port: number,
    override: Partial<Algorithms>,
    peer: Peer,
): Promise<Attempt> =>
    await new Promise((resolve, reject) => {
        const client = new Client();
        let offered = 0;
        let negotiated = '';
        const end = (outcome: Outcome, said: string): void => {
            client.end();
            resolve({ offered, outcome, said });
        };
        client.on('handshake', (value) => {
            negotiated = `${value.kex} ${value.cs.cipher} ${value.cs.mac} ${value.serverHostKey}`;
        });
        client.on('ready', () => {
            end('proved', `proved (${negotiated})`);
        });
        client.on('error', (error) => {
            end('refused', `refused: ${error.message}`);
        });
        client.on('close', () => {
            end('hung-up', `closed${negotiated === '' ? '' : ` after (${negotiated})`}`);
        });
        try {
            client.connect({
                algorithms: { ...linkAlgorithms(goLink.deviceKey), ...override },
                authHandler:
                    peer.login === undefined
                        ? [{ agent: new Held(peer.keys), type: 'agent', username: 'spwn' }]
                        : [{ key: peer.login, type: 'publickey', username: 'spwn' }],
                debug: (line) => {
                    offered += counted(line);
                },
                host: '127.0.0.1',
                hostVerifier: () => true,
                port,
                readyTimeout: 20_000,
                username: 'spwn',
            });
        } catch (error) {
            if (!unsupported(error)) {
                reject(error instanceof Error ? error : new Error(messageOf(error)));
                return;
            }
            resolve({
                offered,
                outcome: 'unoffered',
                said: `cannot offer it: ${messageOf(error)}`,
            });
        }
    });

export const heldHostKey = (type: 'ecdsa' | 'ed25519'): ParsedKey => {
    if (type === 'ecdsa') {
        return hostKeyOf(deviceKey());
    }
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
    const line = lineOf(marshal('ssh-ed25519', raw));
    return Object.assign(parsed(line), {
        getPrivatePEM: () => 'held',
        sign: (data: Buffer) => sign(null, data, privateKey),
    });
};

// value: a peer door that answers with the lists given and its own host key, lets any key in, and refuses every ask
// of the link on purpose: what a dial against it proves is the handshake.
export const peerDoor = async (
    override: Partial<Algorithms>,
    host: ParsedKey,
): Promise<Listening> => {
    const server = new Server({
        algorithms: { ...linkAlgorithms([host.type]), ...override },
        hostKeys: [{ key: host }],
        ident: version,
    });
    server.on('connection', (connection) => {
        connection.on('authentication', (context) => {
            context.accept();
        });
        connection.on('channel', (type, accept, refuse) => {
            if (type !== channelType) {
                refuse(3);
                return;
            }
            const channel = accept();
            channel.on('data', () => {
                channel.write(replyBytes({ refused: 'the peer door refuses on purpose' }));
            });
        });
        connection.on('error', () => undefined);
    });
    return await listen((socket) => {
        server.injectSocket(socket);
    });
};

export interface Dialed {
    readonly outcome: Outcome;
    readonly said: string;
    readonly signatures: number;
}

// value: the Go dial at a door, pinned to the print given: how it ended, and what its own words were.
export const goDial = async (
    oracle: Oracle,
    port: number,
    fingerprint: string,
): Promise<Dialed> => {
    const run = Bun.spawn(
        [
            oracle.program,
            'dial',
            '-address',
            `127.0.0.1:${port}`,
            '-key',
            oracle.goKey,
            '-fingerprint',
            fingerprint,
        ],
        { env: {}, stderr: 'pipe', stdout: 'pipe' },
    );
    await run.exited;
    const out = await new Response(run.stdout).text();
    const said = out.trim();
    const reached = said.includes('the peer door refuses on purpose');
    return { outcome: reached ? 'proved' : 'refused', said, signatures: signaturesIn(said) };
};

const signaturesIn = (said: string): number => {
    const found = /(?<count>\d+) signatures/u.exec(said);
    return Number(found?.groups?.count ?? Number.NaN);
};

// value: the TypeScript dial at a door, pinned to the print given: how it ended, and how many signatures the device
// key made on the way, which a refused host must leave at none.
export const tsDial = async (
    port: number,
    key: DeviceKey,
    fingerprint: string,
): Promise<Dialed> => {
    const began = performance.now();
    const before = key.signed();
    try {
        const way = await dial(connect(port, '127.0.0.1'), key, fingerprint);
        const reply = await way.ask(0x63, Buffer.alloc(0));
        way.close();
        return {
            outcome: 'proved',
            said: `proved, the ask answered ${JSON.stringify(reply.refused ?? reply.body?.length)}`,
            signatures: key.signed() - before,
        };
    } catch (error) {
        const took = ((performance.now() - began) / 1000).toFixed(1);
        return {
            outcome: 'refused',
            said: `refused: ${messageOf(error)} after ${took}s`,
            signatures: key.signed() - before,
        };
    }
};
