import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveAgent } from './agent.ts';
import { check, messageOf } from './checks.ts';
import type { Check } from './checks.ts';
import { deviceKey } from './enclave.ts';
import type { DeviceKey } from './enclave.ts';
import { CutError, guest } from './guest.ts';
import type { Shell } from './guest.ts';
import { start } from './tasks.ts';
import type { Sshd } from './world.ts';

const empty = Buffer.alloc(0);
const mebi = 2 ** 20;

const sum = (data: Buffer): string => createHash('sha256').update(data).digest('hex');

const refusedPrint = async (sshd: Sshd, key: DeviceKey): Promise<Check> => {
    const name = "a print not the sshd's is refused before any signature";
    try {
        await guest(
            { host: sshd.host, port: sshd.port },
            key,
            sshd.user,
            `SHA256:${'A'.repeat(43)}`,
        );
        return check(name, false, 'proved');
    } catch (error) {
        return check(name, key.signed() === 0, `${messageOf(error)}, ${key.signed()} signatures`);
    }
};

const words = 'a\'b; echo pwned $(id) "c" `x` \\ *';

const wordsAndBound = async (shell: Shell): Promise<Check[]> => {
    const printed = await shell.run({ input: empty, most: mebi, words: ['printf', '%s', words] });
    const zeros = await shell.run({
        input: empty,
        most: 1000,
        words: ['head', '-c', '100000', '/dev/zero'],
    });
    const exited = await shell.run({ input: empty, most: mebi, words: ['sh', '-c', 'exit 7'] });
    return [
        check(
            "a command's words reach the guest unchanged",
            printed.exit === 0 && printed.output === words,
            JSON.stringify(printed),
        ),
        check(
            'output past the bound is kept to the bound',
            zeros.output.length === 1000,
            `${zeros.output.length} bytes`,
        ),
        check("a command's exit is read", exited.exit === 7, String(exited.exit)),
    ];
};

const cutOff = async (shell: Shell): Promise<Check> => {
    const name = 'a command cut by its context ends at once with what it printed';
    const began = performance.now();
    try {
        await shell.run({
            cut: AbortSignal.timeout(2000),
            input: empty,
            most: mebi,
            words: ['sh', '-c', 'echo before; sleep 30'],
        });
        return check(name, false, 'it ended by itself');
    } catch (error) {
        const printed = error instanceof CutError ? error.ran.output : undefined;
        const took = performance.now() - began;
        return check(
            name,
            printed === 'before\n' && took < 5000,
            `${JSON.stringify(printed)} after ${took.toFixed(0)} ms`,
        );
    }
};

const throughStdin = async (shell: Shell): Promise<Check[]> => {
    const blob = Buffer.from(Uint8Array.from({ length: mebi + 333 }, (_, at) => (at * 7) % 256));
    const stored = await shell.run({
        input: blob,
        most: mebi,
        words: ['sh', '-c', 'cat > blob.bin && sha256sum blob.bin'],
    });
    const back = await shell.run({
        input: empty,
        most: mebi,
        words: [
            'sh',
            '-c',
            String.raw`cat blob.bin | od -An -v -tx1 | tr -d " \n" | head -c 64; rm blob.bin`,
        ],
    });
    return [
        check(
            'a MiB and more crosses stdin byte for byte',
            stored.output.startsWith(sum(blob)),
            stored.output,
        ),
        check(
            'and it comes back as it went',
            back.output === blob.subarray(0, 32).toString('hex'),
            back.output,
        ),
    ];
};

interface Step {
    readonly exit: number;
    readonly name: string;
    readonly pinned: boolean;
    readonly signed: boolean;
    readonly words: string[];
}

const steps: readonly Step[] = [
    {
        exit: 0,
        name: "the owner's ssh logs in to the pinned host through the agent",
        pinned: true,
        signed: true,
        words: ['true'],
    },
    {
        exit: 7,
        name: "a command's exit passes through ssh",
        pinned: true,
        signed: true,
        words: ["sh -c 'exit 7'"],
    },
    {
        exit: 255,
        name: 'a login to a host no record pins is refused before any signature',
        pinned: false,
        signed: false,
        words: ['true'],
    },
];

const options = (folder: string, socket: string): string[] =>
    [
        `IdentityAgent=${socket}`,
        `IdentityFile=${folder}/device.pub`,
        'IdentitiesOnly=yes',
        'PasswordAuthentication=no',
        'KbdInteractiveAuthentication=no',
        'BatchMode=yes',
        `UserKnownHostsFile=${folder}/known_hosts`,
        'GlobalKnownHostsFile=none',
        'StrictHostKeyChecking=yes',
        'HostKeyAlgorithms=ssh-ed25519',
        'ForwardAgent=no',
        'UpdateHostKeys=no',
    ].flatMap((each) => ['-o', each]);

const ownerStep = async (
    sshd: Sshd,
    key: DeviceKey,
    folder: string,
    step: Step,
): Promise<Check> => {
    const hostKey = sshd.hostLine.split(' ').slice(0, 2).join(' ');
    const socket = join(folder, 'agent.sock');
    rmSync(socket, { force: true });
    const server = createServer((connection) => {
        start(serveAgent(connection, key, (line) => step.pinned && line === hostKey));
    });
    await new Promise<void>((resolve) => {
        server.listen(socket, resolve);
    });
    const before = key.signed();
    const ssh = Bun.spawn(
        [
            '/usr/bin/ssh',
            '-F',
            '/dev/null',
            '-p',
            String(sshd.port),
            '-l',
            sshd.user,
            ...options(folder, socket),
            '-T',
            sshd.host,
            '--',
            ...step.words,
        ],
        { env: { HOME: folder, PATH: '/usr/bin:/bin' }, stderr: 'pipe', stdout: 'pipe' },
    );
    const exit = await ssh.exited;
    const said = await new Response(ssh.stderr).text();
    server.close();
    return check(
        step.name,
        exit === step.exit && key.signed() > before === step.signed,
        `ssh exited ${exit}, ${key.signed() - before} signatures; said ${JSON.stringify(said.slice(0, 200))}`,
    );
};

const owners = async (sshd: Sshd, key: DeviceKey): Promise<Check[]> => {
    const folder = mkdtempSync(join(tmpdir(), 't0-ssh-owner-'));
    writeFileSync(join(folder, 'device.pub'), `${key.line}\n`, { mode: 0o600 });
    const hostKey = sshd.hostLine.split(' ').slice(0, 2).join(' ');
    writeFileSync(join(folder, 'known_hosts'), `[${sshd.host}]:${sshd.port} ${hostKey}\n`, {
        mode: 0o600,
    });
    const checks: Check[] = [];
    for (const step of steps) {
        checks.push(await ownerStep(sshd, key, folder, step));
    }
    rmSync(folder, { force: true, recursive: true });
    return checks;
};

export const storyNames: readonly string[] = [
    "a print not the sshd's is refused before any signature",
    'the pinned print lets the device key in',
    "a command's words reach the guest unchanged",
    'output past the bound is kept to the bound',
    "a command's exit is read",
    'a command cut by its context ends at once with what it printed',
    'a MiB and more crosses stdin byte for byte',
    'and it comes back as it went',
    ...steps.map((step) => step.name),
];

// invariant: `specs/adapters/sshd/main.go`'s `reached` and `owners`, on ssh2, against the same real sshd: a print not
// the sshd's is refused before any signature; the pinned print lets the device key in; a command's words arrive
// unchanged; output past the bound is kept to the bound; a command cut ends at once with what it printed; a MiB and
// more crosses stdin and comes back byte for byte (what `machines cp` asks of the shell); and the owner's own
// `/usr/bin/ssh` logs in through the agent of `agent.ts` to the pinned host, and is refused before any signature where
// no record pins the host.
export const story = async (sshd: Sshd): Promise<Check[]> => {
    const key = deviceKey(await Bun.file(sshd.key).text());
    const checks = [await refusedPrint(sshd, key)];
    const shell = await guest({ host: sshd.host, port: sshd.port }, key, sshd.user, sshd.pin);
    const tuple = shell.negotiated();
    checks.push(
        check(
            'the pinned print lets the device key in',
            key.signed() > 0,
            `${tuple?.kex} ${tuple?.cs.cipher} ${tuple?.serverHostKey}, ${key.signed()} signatures`,
        ),
        ...(await wordsAndBound(shell)),
        await cutOff(shell),
        ...(await throughStdin(shell)),
    );
    shell.close();
    return [...checks, ...(await owners(sshd, key))];
};
