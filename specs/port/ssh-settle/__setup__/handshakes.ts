import { generateKeyPairSync, sign } from 'node:crypto';
import { connect, createServer } from 'node:net';
import type { Socket } from 'node:net';
import { BaseAgent, Client, Server, utils } from 'ssh2';
import type { Algorithms, ParsedKey } from 'ssh2';

import { deviceKey } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import { answer, channelType, dial, goLink, handshake, linkAlgorithms, version } from './link.ts';
import { lineOf, marshal } from './wire.ts';

// value: the Go end, when the run has one: the oracle's program, its door's port, and the key files both ends use.
export interface Oracle {
    readonly door: number;
    readonly goKey: string;
    readonly program: string;
    readonly tsKey: string;
}

interface Listening {
    readonly close: () => void;
    readonly port: number;
}

const listen = (onSocket: (socket: Socket) => void): Promise<Listening> =>
    new Promise((resolve) => {
        const server = createServer(onSocket);
        server.listen(0, '127.0.0.1', () => {
            const address = server.address();
            resolve({
                close: () => server.close(),
                port: typeof address === 'object' && address !== null ? address.port : 0,
            });
        });
    });

const parsedKey = (line: string): ParsedKey => {
    const key = utils.parseKey(line);
    if (key instanceof Error || Array.isArray(key)) {
        throw new TypeError('no key');
    }
    return key;
};

class Agent extends BaseAgent {
    readonly #keys: DeviceKey[];

    constructor(keys: DeviceKey[]) {
        super();
        this.#keys = keys;
    }

    override getIdentities(callback: (error: Error | null, keys?: ParsedKey[]) => void): void {
        callback(
            null,
            this.#keys.map((key) => parsedKey(key.line)),
        );
    }

    override sign(
        key: ParsedKey,
        data: Buffer,
        _options: { hash?: string },
        callback: (error: Error | null, signature?: Buffer) => void,
    ): void {
        const held = this.#keys.find((k) => k.blob.equals(key.getPublicSSH()));
        callback(held === undefined ? new Error('not held') : null, held?.sign(data));
    }
}

// value: a peer that dials with the lists given, every other list the link's; how its handshake ended, and how many
// keys of its agent were offered before it did.
const peerDial = (
    port: number,
    override: Partial<Algorithms>,
    keys: DeviceKey[],
    publicKey?: string,
): Promise<{ offered: number; said: string }> =>
    new Promise((resolve) => {
        const client = new Client();
        let offered = 0;
        let negotiated = '';
        const end = (said: string): void => {
            client.end();
            resolve({ offered, said });
        };
        client.on('handshake', (n) => {
            negotiated = `${n.kex} ${n.cs.cipher} ${n.cs.mac} ${n.serverHostKey}`;
        });
        client.on('ready', () => end(`proved (${negotiated})`));
        client.on('error', (error) => end(`refused: ${error.message}`));
        client.on('close', () => end(`closed${negotiated === '' ? '' : ` after (${negotiated})`}`));
        try {
            offer(client, port, override, keys, publicKey, (line) => {
                offered += line.includes('Client: Agent key #') && line.includes('failed') ? 1 : 0;
            });
        } catch (error) {
            resolve({ offered, said: `cannot offer it: ${(error as Error).message}` });
        }
    });

const offer = (
    client: Client,
    port: number,
    override: Partial<Algorithms>,
    keys: DeviceKey[],
    publicKey: string | undefined,
    debug: (line: string) => void,
): void => {
    client.connect({
        algorithms: { ...linkAlgorithms(goLink.deviceKey), ...override },
        authHandler:
            publicKey === undefined
                ? [{ agent: new Agent(keys), type: 'agent', username: 'spwn' }]
                : [{ key: publicKey, type: 'publickey', username: 'spwn' }],
        debug,
        host: '127.0.0.1',
        hostVerifier: () => true,
        port,
        readyTimeout: 20_000,
        username: 'spwn',
    });
};

const heldHostKey = (type: 'ecdsa' | 'ed25519'): ParsedKey => {
    if (type === 'ecdsa') {
        const key = deviceKey();
        return Object.assign(parsedKey(key.line), {
            getPrivatePEM: () => 'held',
            sign: (data: Buffer) => key.sign(data),
        });
    }
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
    return Object.assign(parsedKey(lineOf(marshal('ssh-ed25519', raw))), {
        getPrivatePEM: () => 'held',
        sign: (data: Buffer) => sign(null, data, privateKey),
    });
};

// value: a peer door that answers with the lists given and its own host key, lets any key in, and refuses every ask
// of the link on purpose: what a dial against it proves is the handshake.
const peerDoor = async (override: Partial<Algorithms>, host: ParsedKey): Promise<Listening> => {
    const server = new Server({
        algorithms: { ...linkAlgorithms([host.type]), ...override },
        hostKeys: [{ key: host }],
        ident: version,
    });
    server.on('connection', (connection) => {
        connection.on('authentication', (context) => context.accept());
        connection.on('channel', (type, accept, refuse) => {
            if (type !== channelType) {
                refuse(3);
                return;
            }
            const channel = accept();
            channel.on('data', () => {
                const body = Buffer.from('{"refused":"the peer door refuses on purpose"}');
                const head = Buffer.alloc(5);
                head[0] = 0x72;
                head.writeUInt32BE(body.length, 1);
                channel.write(Buffer.concat([head, body]));
            });
        });
        connection.on('error', () => undefined);
    });
    return await listen((socket) => server.injectSocket(socket));
};

const goDial = async (
    oracle: Oracle | undefined,
    port: number,
    fingerprint: string,
): Promise<string> => {
    if (oracle === undefined) {
        return 'no oracle in this run';
    }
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
        {
            env: {},
            stderr: 'pipe',
            stdout: 'pipe',
        },
    );
    await run.exited;
    return (await new Response(run.stdout).text()).trim();
};

const tsDial = async (port: number, key: DeviceKey, fingerprint: string): Promise<string> => {
    const began = performance.now();
    const signedBefore = key.signed();
    try {
        const way = await dial(connect(port, '127.0.0.1'), key, fingerprint);
        const reply = await way.ask(0x63, Buffer.alloc(0));
        way.close();
        return `proved, the ask answered ${JSON.stringify(reply.refused ?? reply.body?.length)}, ${key.signed() - signedBefore} signatures`;
    } catch (error) {
        const took = ((performance.now() - began) / 1000).toFixed(1);
        return `refused: ${(error as Error).message} after ${took}s, ${key.signed() - signedBefore} signatures`;
    }
};

const outside: { name: string; override: Partial<Algorithms>; seen: boolean }[] = [
    ...goLink.cipher.map((name) => ({
        name: `cipher ${name} alone`,
        override: { cipher: [name] },
        seen: true,
    })),
    ...goLink.hmac.map((name) => ({
        name: `mac ${name} alone`,
        override: { hmac: [name] },
        seen: true,
    })),
    { name: 'kex curve25519-sha256 alone', override: { kex: ['curve25519-sha256'] }, seen: true },
    {
        name: 'kex curve25519-sha256@libssh.org alone',
        override: { kex: ['curve25519-sha256@libssh.org'] },
        seen: false,
    },
    {
        name: 'kex ecdh-sha2-nistp256 alone',
        override: { kex: ['ecdh-sha2-nistp256'] },
        seen: false,
    },
    {
        name: 'kex diffie-hellman-group14-sha256 alone',
        override: { kex: ['diffie-hellman-group14-sha256'] },
        seen: false,
    },
    { name: 'cipher aes128-ctr alone', override: { cipher: ['aes128-ctr'] }, seen: false },
    { name: 'cipher aes256-ctr alone', override: { cipher: ['aes256-ctr'] }, seen: false },
    {
        name: 'cipher aes128-ctr with mac hmac-sha2-256-etm alone',
        override: { cipher: ['aes128-ctr'], hmac: ['hmac-sha2-256-etm@openssh.com'] },
        seen: false,
    },
    {
        name: 'mac hmac-sha1 alone: an AEAD cipher negotiates no MAC, in x/crypto as in ssh2',
        override: { hmac: ['hmac-sha1'] },
        seen: true,
    },
    {
        name: 'compression zlib@openssh.com alone',
        override: { compress: ['zlib@openssh.com'] },
        seen: false,
    },
    {
        name: 'host key ssh-ed25519 alone',
        override: { serverHostKey: ['ssh-ed25519'] },
        seen: false,
    },
    {
        name: 'host key rsa-sha2-256 alone',
        override: { serverHostKey: ['rsa-sha2-256'] },
        seen: false,
    },
];

const verdict = (expected: boolean, said: string): string =>
    said.startsWith('proved') === expected ? 'ok  ' : 'FAIL';

// invariant: the TypeScript door, and the Go door beside it when the run has one, are met by the same peers: each
// algorithm of the Go list alone is seen, each one outside it alone is refused, and both doors say the same.
const doorSide = async (oracle: Oracle | undefined, lines: string[]): Promise<void> => {
    const ts = oracle === undefined ? deviceKey() : deviceKey(await Bun.file(oracle.tsKey).text());
    const peer = ts;
    const tsDoor = await listen((socket) => {
        void answer(
            {
                key: deviceKey(),
                recognize: (line) => line === peer.line,
                serve: () => ({ refused: 'no' }),
            },
            socket,
        );
    });
    lines.push(
        "## The door: a peer offers one list, the rest the link's",
        '',
        '| case | expected | TypeScript door (ssh2) | Go door | same |',
        '| --- | --- | --- | --- | --- |',
    );
    for (const c of outside) {
        const there = await peerDial(tsDoor.port, c.override, [peer]);
        const go =
            oracle === undefined
                ? { said: 'no oracle' }
                : await peerDial(oracle.door, c.override, [peer]);
        const same = there.said.split(' ')[0] === go.said.split(' ')[0];
        lines.push(
            `| ${c.name} | ${c.seen ? 'seen' : 'refused'} | ${verdict(c.seen, there.said)} ${there.said} | ${go.said} | ${same ? 'yes' : 'NO'} |`,
        );
    }
    const ed = generateKeyPairSync('ed25519')
        .privateKey.export({ format: 'pem', type: 'pkcs8' })
        .toString();
    const edLogin = await peerDial(tsDoor.port, {}, [], ed);
    const edGo =
        oracle === undefined ? { said: 'no oracle' } : await peerDial(oracle.door, {}, [], ed);
    lines.push(
        `| a login with an ed25519 key | refused | ${verdict(false, edLogin.said)} ${edLogin.said} | ${edGo.said} | - |`,
    );
    const strangers = [deviceKey(), deviceKey(), deviceKey(), deviceKey(), deviceKey(), peer];
    const tries = await peerDial(tsDoor.port, {}, strangers);
    const triesGo =
        oracle === undefined
            ? { offered: 0, said: 'no oracle' }
            : await peerDial(oracle.door, {}, strangers);
    lines.push(
        `| an agent of five unknown keys, then the trusted one | hung up | ${tries.said}, ${tries.offered} keys refused | ${triesGo.said}, ${triesGo.offered} keys refused | ${tries.offered === triesGo.offered ? 'yes' : 'NO'} |`,
    );
    tsDoor.close();
};

// invariant: the TypeScript dial, and the Go dial beside it, meet the same peer doors: a door with the link's lists
// and the pinned key is proved; a door with one list outside the Go's, another host key type, or another key than
// the one pinned is refused before this Mac's key signs.
const dialSide = async (oracle: Oracle | undefined, lines: string[]): Promise<void> => {
    const ts = oracle === undefined ? deviceKey() : deviceKey(await Bun.file(oracle.tsKey).text());
    lines.push(
        '',
        "## The dial: a peer door answers with one list, the rest the link's",
        '',
        '| case | expected | TypeScript dial (ssh2) | Go dial | ',
        '| --- | --- | --- | --- |',
    );
    const cases: {
        host: 'ecdsa' | 'ed25519';
        name: string;
        override: Partial<Algorithms>;
        pinned: boolean;
        seen: boolean;
    }[] = [
        {
            host: 'ecdsa',
            name: "the link's lists, the pinned key",
            override: {},
            pinned: true,
            seen: true,
        },
        ...outside
            .filter((c) => c.override.serverHostKey === undefined)
            .map((c) => ({
                host: 'ecdsa' as const,
                name: c.name,
                override: c.override,
                pinned: true,
                seen: c.seen,
            })),
        {
            host: 'ecdsa',
            name: 'a P-256 host key not the one pinned',
            override: {},
            pinned: false,
            seen: false,
        },
        {
            host: 'ed25519',
            name: 'an ed25519 host key, pinned',
            override: {},
            pinned: true,
            seen: false,
        },
    ];
    for (const c of cases) {
        const host = heldHostKey(c.host);
        let peerDoorAt: Listening;
        try {
            peerDoorAt = await peerDoor(c.override, host);
        } catch (error) {
            lines.push(
                `| ${c.name} | ${c.seen ? 'seen' : 'refused'} | no peer door: ssh2 cannot offer it (${(error as Error).message}) | - |`,
            );
            continue;
        }
        const fingerprint = c.pinned ? fingerprintOfKey(host) : deviceKey().fingerprint;
        const there = await tsDial(peerDoorAt.port, ts, fingerprint);
        const go = await goDial(oracle, peerDoorAt.port, fingerprint);
        lines.push(
            `| ${c.name} | ${c.seen ? 'seen' : 'refused'} | ${verdict(c.seen, there)} ${there} | ${go} |`,
        );
        peerDoorAt.close();
    }
};

const fingerprintOfKey = (key: ParsedKey): string => deviceKeyPrint(key.getPublicSSH());

const deviceKeyPrint = (blob: Buffer): string =>
    `SHA256:${new Bun.CryptoHasher('sha256').update(blob).digest('base64').replace(/[=]+$/u, '')}`;

// invariant: the limits of point 6: a peer that connects and says nothing is cut by the TypeScript door at the
// handshake's ten seconds, as by the Go door; a door that never speaks is given up by the TypeScript dial at the same
// limit, as by the Go dial.
const limits = async (oracle: Oracle | undefined, lines: string[]): Promise<void> => {
    lines.push('', '## The limits', '');
    const silentAt = async (port: number): Promise<string> => {
        const began = performance.now();
        const socket = connect(port, '127.0.0.1');
        socket.on('data', () => undefined);
        socket.on('error', () => undefined);
        await new Promise((resolve) => socket.on('close', resolve));
        return `${((performance.now() - began) / 1000).toFixed(1)}s`;
    };
    const tsDoor = await listen((socket) => {
        void answer({ key: deviceKey(), recognize: () => false, serve: () => undefined }, socket);
    });
    lines.push(
        `- a silent peer, the TypeScript door: closed after ${await silentAt(tsDoor.port)} (limit ${handshake / 1000}s)`,
    );
    tsDoor.close();
    if (oracle !== undefined) {
        lines.push(`- a silent peer, the Go door: closed after ${await silentAt(oracle.door)}`);
    }
    const mute = await listen(() => undefined);
    const key = deviceKey();
    lines.push(
        `- a door that never speaks, the TypeScript dial: ${await tsDial(mute.port, key, key.fingerprint)}`,
        `- a door that never speaks, the Go dial: ${await goDial(oracle, mute.port, key.fingerprint)}`,
    );
    mute.close();
};

export const handshakes = async (oracle: Oracle | undefined): Promise<string[]> => {
    const lines: string[] = [];
    await doorSide(oracle, lines);
    await dialSide(oracle, lines);
    await limits(oracle, lines);
    return lines;
};
