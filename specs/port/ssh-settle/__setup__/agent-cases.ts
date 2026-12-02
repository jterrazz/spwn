import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AgentProtocol } from 'ssh2';

import { serveAgent } from './agent.ts';
import { check } from './checks.ts';
import type { Check } from './checks.ts';
import { deviceKey, ecdsaBlob } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import { parsed } from './link.ts';
import { start } from './tasks.ts';
import { bufferOf } from './wire.ts';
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

// value: what the Go client said of one case: `ok`, or `FAIL` with the words it gave for it.
export interface Verdict {
    readonly detail: string;
    readonly verdict: 'FAIL' | 'ok';
}

export interface Asked {
    readonly cases: ReadonlyMap<string, Verdict>;
    readonly exit: number;
    readonly said: string;
    readonly signatures: number;
}

const protocolAgent = (socket: Socket, key: DeviceKey): void => {
    const protocol = new AgentProtocol(false);
    protocol.on('identities', (request) => {
        protocol.getIdentitiesReply(request, [parsed(key.line)]);
    });
    protocol.on('sign', (request, _key, data) => {
        const signature = key.sign(bufferOf(data));
        protocol.signReply(request, ecdsaBlob(signature));
    });
    socket.pipe(protocol).pipe(socket);
};

const verdictOf = (said: string, name: string): undefined | Verdict => {
    const lines = said.split('\n');
    if (lines.includes(`ok   ${name}`)) {
        return { detail: '', verdict: 'ok' };
    }
    const failed = lines.find((line) => line.startsWith(`FAIL ${name}: `));
    return failed === undefined
        ? undefined
        : { detail: failed.slice(`FAIL ${name}: `.length), verdict: 'FAIL' };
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
    const cases = new Map<string, Verdict>();
    for (const name of agentCaseNames) {
        const verdict = verdictOf(go.said, name);
        if (verdict !== undefined) {
            cases.set(name, verdict);
        }
    }
    return { cases, exit: go.exit, said: go.said, signatures: key.signed() - before };
};

// invariant: what ssh2's `AgentProtocol` gives when its handler signs whatever it is asked, as an agent that knew no
// better would, so that no failure is the handler's. The two cases that bind a session fail with the words of
// x/crypto's client for an extension the agent does not know and for a signature that never came: ssh2 answers
// `session-bind@openssh.com` with a failure its caller never sees, and the handler is never asked to sign after it
// (HYPOTHESIS 2026-12-02: the parser leaves the extension's body unread and takes it for the next messages; the read
// that settles it is the `default:` of the message switch of `lib/agent.js`). The case with no binding reaches the
// handler, which signs it where the Go agent refuses: that is the one signature of the run, and its case fails on it.
// Every case that opens with a binding passes the Go client's check by that missing signature, not by a refusal.
const unsupported = 'agent: extension unsupported agent: failed to sign challenge';

const protocolFails = new Map([
    [agentCaseNames[0] ?? '', unsupported],
    [agentCaseNames[1] ?? '', unsupported],
    ['no binding is refused', 'signed: <nil>'],
]);

export const expectedFor = (kind: Kind, name: string): Verdict => {
    const detail = kind === 'protocol' ? protocolFails.get(name) : undefined;
    return detail === undefined ? { detail: '', verdict: 'ok' } : { detail, verdict: 'FAIL' };
};

// value: how a run of the 18 cases ends: the Go client's exit, and the logins the agent signed.
export const expectedRun = (kind: Kind): { exit: number; signatures: number } =>
    kind === 'wire' ? { exit: 0, signatures: 2 } : { exit: 1, signatures: 1 };

const said = (kind: Kind): string =>
    kind === 'wire' ? 'on its own wire' : "on ssh2's AgentProtocol";

export const agentChecks = (kind: Kind, asked: Asked): Check[] => [
    ...agentCaseNames.map((name) => {
        const expected = expectedFor(kind, name);
        const saw = asked.cases.get(name);
        return check(
            `the agent ${said(kind)}: ${name}`,
            JSON.stringify(saw) === JSON.stringify(expected),
            `expected ${JSON.stringify(expected)}, saw ${JSON.stringify(saw)}`,
        );
    }),
    check(
        `the agent ${said(kind)} ends as it must`,
        JSON.stringify({ exit: asked.exit, signatures: asked.signatures }) ===
            JSON.stringify(expectedRun(kind)),
        `exit ${asked.exit}, ${asked.signatures} signatures`,
    ),
];
