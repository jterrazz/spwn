import { connect } from 'node:net';

import type { Ran, Run } from './cases.ts';
import { messageOf } from './checks.ts';
import { dial } from './dial.ts';
import type { Way } from './dial.ts';
import { answer, strictKex } from './door.ts';
import { deviceKey } from './enclave.ts';
import { unknownChannelType } from './link.ts';
import { goDial, listen } from './peers.ts';
import { start } from './tasks.ts';
import type { Oracle } from './world.ts';

const refusal = 'the TypeScript door refuses this challenge on purpose';

const channelTypes = [
    'session',
    'direct-tcpip',
    'forwarded-tcpip',
    'x11',
    'auth-agent@openssh.com',
    'link@spwn2',
];

const trimmed = async (path: string): Promise<string> => {
    const text = await Bun.file(path).text();
    return text.trim();
};

// invariant: point (b), the Go dial at the TypeScript door: both keys proved, the channel `link@spwn` opened, and the
// door's refusal of the challenge read by the Go link word for word.
const goDialRun = (oracle: Oracle): Run => ({
    name: 'the Go dial proves the TypeScript door and reads its refusal word for word',
    run: async (): Promise<Ran> => {
        const key = deviceKey(await Bun.file(oracle.tsKey).text());
        const goLine = await trimmed(`${oracle.goKey}.line`);
        const door = await listen((socket) => {
            start(
                answer(
                    {
                        key,
                        recognize: (line) => line === goLine,
                        serve: (_line, op) => (op === 0x63 ? { refused: refusal } : undefined),
                    },
                    socket,
                ),
            );
        });
        const before = strictKex();
        const dialed = await goDial(oracle, door.port, key.fingerprint);
        const strict = strictKex() > before;
        door.close();
        return {
            actual: {
                read: dialed.said.includes(refusal) ? 'word for word' : 'otherwise',
                strict,
            },
            expected: { read: 'word for word', strict: true },
            name: 'the Go dial proves the TypeScript door and reads its refusal word for word',
            said: dialed.said,
        };
    },
});

const withWay = async <Seen>(oracle: Oracle, use: (way: Way) => Promise<Seen>): Promise<Seen> => {
    const key = deviceKey(await Bun.file(oracle.tsKey).text());
    const way = await dial(
        connect(oracle.door, '127.0.0.1'),
        key,
        await trimmed(`${oracle.goKey}.print`),
    );
    try {
        return await use(way);
    } finally {
        way.close();
    }
};

const askRun = (oracle: Oracle, name: string, op: number, body: Buffer): Run => ({
    name,
    run: async (): Promise<Ran> => {
        const reply = await withWay(oracle, async (way) => await way.ask(op, body));
        const answered = (reply.body?.length ?? 0) > 0 || reply.refused !== undefined;
        return {
            actual: { answered },
            expected: { answered: true },
            name,
            said: `${reply.body?.toString().slice(0, 120) ?? ''} ${reply.refused ?? ''}`,
        };
    },
});

const typeRun = (oracle: Oracle, type: string): Run => ({
    name: `the Go door refuses the channel type ${type} as unknown`,
    run: async (): Promise<Ran> => {
        const reason = await withWay(oracle, async (way) => await way.open(type));
        return {
            actual: { reason },
            expected: { reason: unknownChannelType },
            name: `the Go door refuses the channel type ${type} as unknown`,
            said: String(reason),
        };
    },
});

const wrongPrintRun = (oracle: Oracle): Run => ({
    name: 'a dial pinned to another print is refused before any signature',
    run: async (): Promise<Ran> => {
        const key = deviceKey(await Bun.file(oracle.tsKey).text());
        const before = key.signed();
        let said = 'proved';
        try {
            await dial(connect(oracle.door, '127.0.0.1'), key, deviceKey().fingerprint);
        } catch (error) {
            said = messageOf(error);
        }
        return {
            actual: { proved: said === 'proved', signed: key.signed() - before },
            expected: { proved: false, signed: 0 },
            name: 'a dial pinned to another print is refused before any signature',
            said,
        };
    },
});

export const linkRuns = (oracle: Oracle): readonly Run[] => [
    goDialRun(oracle),
    askRun(
        oracle,
        'the TypeScript dial gets a challenge answered by the Go door',
        0x63,
        Buffer.alloc(0),
    ),
    askRun(
        oracle,
        'the TypeScript dial gets a frame answered by the Go door',
        0x73,
        Buffer.from('{}'),
    ),
    ...channelTypes.map((type) => typeRun(oracle, type)),
    wrongPrintRun(oracle),
];
