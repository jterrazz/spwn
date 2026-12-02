import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AgentProtocol } from 'ssh2';

import { serveAgent } from './agent.ts';
import { check } from './checks.ts';
import type { Check } from './checks.ts';
import { deviceKey } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import { parsed } from './link.ts';
import { start } from './tasks.ts';
import type { Oracle } from './world.ts';

// value: the cases of `core/engine/link/specs/agent_test.go:81-196` as the Go oracle's driver words them, in the order
// it asks them: 18 of them.
export const agentCaseNames: readonly string[] = [
    'a login bound to a pinned guest is signed by the device key',
    'a login bound to the host of a pinned guest is signed by the device key',
    'no binding is refused',
    'a binding the host key did not sign is refused',
    'a host key not pinned is refused',
    'a forwarded binding is refused',
    'a login for another session is refused',
    'a signature of a file is refused',
    'a login with bytes after it is refused',
    "a login bound to a host other than the session's is refused",
    'a login bound to a host with bytes after it is refused',
    'a binding refused leaves the connection signing nothing',
    'no key is changed: add',
    'no key is changed: remove',
    'no key is changed: remove all',
    'no key is changed: lock',
    'no key is changed: unlock',
    'no extension but the session binding',
];

// value: the two agents the cases are asked of: the one written on the agent's own wire, which is the link's, and
// the one ssh2's `AgentProtocol` allows, which answers every extension with a failure it never shows its caller.
export type Kind = 'protocol' | 'wire';

export interface Asked {
    readonly cases: ReadonlyMap<string, 'FAIL' | 'ok'>;
    readonly exit: number;
    readonly said: string;
    readonly signatures: number;
}

const protocolAgent = (socket: Socket, key: DeviceKey): void => {
    const protocol = new AgentProtocol(false);
    protocol.on('identities', (request) => {
        protocol.getIdentitiesReply(request, [parsed(key.line)]);
    });
    protocol.on('sign', (request) => {
        protocol.failureReply(request);
    });
    socket.pipe(protocol).pipe(socket);
};

const verdictOf = (said: string, name: string): 'FAIL' | 'ok' | undefined => {
    const lines = said.split('\n');
    if (lines.includes(`ok   ${name}`)) {
        return 'ok';
    }
    return lines.some((line) => line.startsWith(`FAIL ${name}: `)) ? 'FAIL' : undefined;
};

const spawned = async (words: string[]): Promise<{ exit: number; said: string }> => {
    const run = Bun.spawn(words, { env: {}, stderr: 'pipe', stdout: 'pipe' });
    const exit = await run.exited;
    const out = await new Response(run.stdout).text();
    const err = await new Response(run.stderr).text();
    return { exit, said: `${out}${err}`.trim() };
};

// invariant: point 3. The Go agent's cases are asked by x/crypto's own client of an agent served at a socket, and each
// case's verdict is read back by its name; a binding is the hardest case.
export const askedAgent = async (oracle: Oracle, kind: Kind): Promise<Asked> => {
    const key = deviceKey(await Bun.file(oracle.tsKey).text());
    const pub = await Bun.file(`${oracle.guestKey}.pub`).text();
    const [type, blob] = pub.split(' ');
    const pinnedLine = `${type ?? ''} ${blob ?? ''}`;
    const folder = mkdtempSync(join(tmpdir(), 't0-ssh-agent-'));
    const path = join(folder, 'agent.sock');
    const server = createServer((socket) => {
        if (kind === 'protocol') {
            protocolAgent(socket, key);
            return;
        }
        start(serveAgent(socket, key, (line) => line === pinnedLine));
    });
    await new Promise<void>((resolve) => {
        server.listen(path, resolve);
    });
    const before = key.signed();
    const go = await spawned([
        oracle.program,
        'agent',
        '-socket',
        path,
        '-guest',
        oracle.guestKey,
        '-device',
        key.line,
    ]);
    server.close();
    rmSync(folder, { force: true, recursive: true });
    const cases = new Map<string, 'FAIL' | 'ok'>();
    for (const name of agentCaseNames) {
        const verdict = verdictOf(go.said, name);
        if (verdict !== undefined) {
            cases.set(name, verdict);
        }
    }
    return { cases, exit: go.exit, said: go.said, signatures: key.signed() - before };
};

// value: the two cases ssh2's `AgentProtocol` fails, and must: it answers `session-bind@openssh.com` with a failure its
// caller never sees, so an agent written on it signs no login. Every other case it passes, by refusing everything.
const protocolFails = new Set(agentCaseNames.slice(0, 2));

export const expectedFor = (kind: Kind, name: string): 'FAIL' | 'ok' =>
    kind === 'protocol' && protocolFails.has(name) ? 'FAIL' : 'ok';

export const agentChecks = (kind: Kind, asked: Asked): Check[] => [
    ...agentCaseNames.map((name) =>
        check(
            `the agent ${kind === 'wire' ? 'on its own wire' : "on ssh2's AgentProtocol"}: ${name}`,
            asked.cases.get(name) === expectedFor(kind, name),
            `expected ${expectedFor(kind, name)}, saw ${asked.cases.get(name) ?? 'nothing'}`,
        ),
    ),
    check(
        `the agent ${kind === 'wire' ? 'on its own wire' : "on ssh2's AgentProtocol"} signs ${kind === 'wire' ? 2 : 0} logins`,
        asked.signatures === (kind === 'wire' ? 2 : 0) && asked.exit === (kind === 'wire' ? 0 : 1),
        `exit ${asked.exit}, ${asked.signatures} signatures`,
    ),
];
