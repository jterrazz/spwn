import { mkdtempSync, rmSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AgentProtocol, utils } from 'ssh2';
import type { ParsedKey } from 'ssh2';

import { serveAgent } from './agent.ts';
import { deviceKey } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import type { Oracle } from './handshakes.ts';
import { answer, dial, unknownChannelType } from './link.ts';

const refusal = 'the TypeScript door refuses this challenge on purpose';

const spawned = async (words: string[]): Promise<{ exit: number; said: string }> => {
    const run = Bun.spawn(words, { env: {}, stderr: 'pipe', stdout: 'pipe' });
    const exit = await run.exited;
    const said = `${await new Response(run.stdout).text()}${await new Response(run.stderr).text()}`;
    return { exit, said: said.trim() };
};

// invariant: point (b) both ways. The Go dial reaches the TypeScript door: both keys proved, the channel `link@spwn`
// opened, and the door's refusal of the challenge read by the Go link word for word. The TypeScript dial reaches the
// Go door: a challenge answered, every other channel type refused as unknown, a frame answered.
export const oracleLink = async (oracle: Oracle): Promise<string[]> => {
    const lines = ['## The link with the Go oracle at one end', ''];
    const ts = deviceKey(await Bun.file(oracle.tsKey).text());
    const goLine = (await Bun.file(`${oracle.goKey}.line`).text()).trim();
    const events: string[] = [];
    const server = createServer((socket: Socket) => {
        void answer(
            {
                key: ts,
                recognize: (line) => line === goLine,
                serve: (_line, op) => (op === 0x63 ? { refused: refusal } : undefined),
                told: (what) => events.push(what),
            },
            socket,
        );
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    const go = await spawned([
        oracle.program,
        'dial',
        '-address',
        `127.0.0.1:${port}`,
        '-key',
        oracle.goKey,
        '-fingerprint',
        ts.fingerprint,
    ]);
    server.close();
    lines.push(
        `- the Go dial against the TypeScript door: ${go.said}`,
        `  ${go.said.includes(refusal) ? 'ok  ' : 'FAIL'} the refusal crossed the channel word for word`,
        ...events.map((e) => `  door: ${e}`),
    );
    const goPrint = (await Bun.file(`${oracle.goKey}.print`).text()).trim();
    const signed = ts.signed();
    try {
        const way = await dial(connect(oracle.door, '127.0.0.1'), ts, goPrint);
        const negotiated = way.negotiated();
        lines.push(
            `- the TypeScript dial against the Go door: proved ${way.line.slice(0, 40)}..., ${ts.signed() - signed} signatures, negotiated ${negotiated?.kex} ${negotiated?.cs.cipher}`,
        );
        const challenge = await way.ask(0x63, Buffer.alloc(0));
        lines.push(
            `  ${challenge.body !== undefined && challenge.body.length > 0 ? 'ok  ' : 'FAIL'} a challenge answered: ${challenge.body?.length ?? 0} bytes, refused ${JSON.stringify(challenge.refused)}`,
        );
        const frame = await way.ask(0x73, Buffer.from('{}'));
        lines.push(
            `  ok   a frame answered: ${frame.body?.toString().slice(0, 120) ?? ''} ${frame.refused ?? ''}`,
        );
        for (const type of [
            'session',
            'direct-tcpip',
            'forwarded-tcpip',
            'x11',
            'auth-agent@openssh.com',
            'link@spwn2',
        ]) {
            const reason = await way.open(type);
            lines.push(
                `  ${reason === unknownChannelType ? 'ok  ' : 'FAIL'} the Go door refuses ${type}: ${String(reason)}`,
            );
        }
        way.close();
    } catch (error) {
        lines.push(`- FAIL the TypeScript dial against the Go door: ${(error as Error).message}`);
    }
    const wrong = deviceKey().fingerprint;
    const before = ts.signed();
    try {
        await dial(connect(oracle.door, '127.0.0.1'), ts, wrong);
        lines.push('- FAIL a dial pinned to another print was proved');
    } catch (error) {
        lines.push(
            `- ${ts.signed() === before ? 'ok  ' : 'FAIL'} a dial pinned to another print is refused before any signature: ${(error as Error).message}`,
        );
    }
    return lines;
};

const parsed = (line: string): ParsedKey => {
    const key = utils.parseKey(line);
    if (key instanceof Error || Array.isArray(key)) {
        throw new TypeError('no key');
    }
    return key;
};

// value: the agent as ssh2's own `AgentProtocol` lets one write it: it lists the key and decides each signature
// alone, since a binding never reaches it.
const ssh2Agent = (socket: Socket, key: DeviceKey): void => {
    const protocol = new AgentProtocol(false);
    protocol.on('identities', (request) =>
        protocol.getIdentitiesReply(request, [parsed(key.line)]),
    );
    protocol.on('sign', (request) => protocol.failureReply(request));
    socket.pipe(protocol).pipe(socket);
};

// invariant: point 3. The Go agent's cases (`agent_test.go:81-196`) are asked by x/crypto's own client of the agent
// written on its wire, and of the agent ssh2's `AgentProtocol` allows; a binding is the hardest case.
export const agentCases = async (oracle: Oracle, guestKey: string): Promise<string[]> => {
    const lines = ["## The agent, asked the Go cases by x/crypto's client", ''];
    const ts = deviceKey(await Bun.file(oracle.tsKey).text());
    const pinnedLine = (await Bun.file(`${guestKey}.pub`).text()).split(' ').slice(0, 2).join(' ');
    const folder = mkdtempSync(join(tmpdir(), 't0-ssh-agent-'));
    for (const [name, serve] of [
        [
            'written on the agent wire (agent.ts)',
            (socket: Socket) => void serveAgent(socket, ts, (line) => line === pinnedLine),
        ],
        ['on ssh2 AgentProtocol', (socket: Socket) => ssh2Agent(socket, ts)],
    ] as const) {
        const socket = join(folder, 'agent.sock');
        rmSync(socket, { force: true });
        const server = createServer(serve);
        await new Promise<void>((resolve) => server.listen(socket, resolve));
        const before = ts.signed();
        const go = await spawned([
            oracle.program,
            'agent',
            '-socket',
            socket,
            '-guest',
            guestKey,
            '-device',
            ts.line,
        ]);
        server.close();
        lines.push(
            `### ${name}: exit ${go.exit}, ${ts.signed() - before} signatures`,
            '',
            '```',
            go.said,
            '```',
            '',
        );
    }
    rmSync(folder, { force: true, recursive: true });
    return lines;
};
