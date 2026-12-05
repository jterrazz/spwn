import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { serveAgent } from './agent.ts';
import { deviceKey } from './enclave.ts';
import { guest } from './link.ts';
import type { Shell } from './link.ts';

export interface Sshd {
    readonly host: string;
    readonly hostLine: string;
    readonly key: string;
    readonly pin: string;
    readonly port: number;
    readonly user: string;
}

const sum = (data: Buffer): string => createHash('sha256').update(data).digest('hex');

// invariant: `specs/adapters/sshd/main.go`'s `reached` and `owners`, on ssh2, against the same real sshd: a print not
// the sshd's is refused before any signature; the pinned print lets the device key in; a command's words arrive
// unchanged; output past the bound is kept to the bound; a command cut ends at once with what it printed; a MiB and
// more crosses stdin and comes back byte for byte (what `machines cp` asks of the shell); and the owner's own
// `/usr/bin/ssh` logs in through the agent of `agent.ts` to the pinned host, and is refused before any signature where
// no record pins the host.
export const story = async (sshd: Sshd): Promise<{ failed: number; lines: string[] }> => {
    const lines: string[] = [];
    let failed = 0;
    const check = (name: string, ok: boolean, detail: string): void => {
        failed += ok ? 0 : 1;
        lines.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${detail}`}`);
    };
    const key = deviceKey(await Bun.file(sshd.key).text());
    const target = { host: sshd.host, port: sshd.port };
    try {
        await guest(target, key, sshd.user, `SHA256:${'A'.repeat(43)}`);
        check("a print not the sshd's is refused before any signature", false, 'proved');
    } catch (error) {
        check(
            "a print not the sshd's is refused before any signature",
            key.signed() === 0,
            `${(error as Error).message}, ${key.signed()} signatures`,
        );
    }
    let shell: Shell;
    try {
        shell = await guest(target, key, sshd.user, sshd.pin);
    } catch (error) {
        check('the pinned print lets the device key in', false, (error as Error).message);
        return { failed, lines };
    }
    const n = shell.negotiated();
    check(
        `the pinned print lets the device key in (${n?.kex} ${n?.cs.cipher} ${n?.serverHostKey})`,
        key.signed() > 0,
        'nothing signed',
    );
    const words = 'a\'b; echo pwned $(id) "c" `x` \\ *';
    const printed = await shell.run(['printf', '%s', words], Buffer.alloc(0), 1 << 20);
    check(
        "a command's words reach the guest unchanged",
        printed.exit === 0 && printed.output === words,
        JSON.stringify(printed),
    );
    const zeros = await shell.run(['head', '-c', '100000', '/dev/zero'], Buffer.alloc(0), 1000);
    check(
        'output past the bound is kept to the bound',
        zeros.output.length === 1000,
        `${zeros.output.length} bytes`,
    );
    const exited = await shell.run(['sh', '-c', 'exit 7'], Buffer.alloc(0), 1 << 20);
    check("a command's exit is read", exited.exit === 7, String(exited.exit));
    const began = performance.now();
    try {
        await shell.run(
            ['sh', '-c', 'echo before; sleep 30'],
            Buffer.alloc(0),
            1 << 20,
            AbortSignal.timeout(2000),
        );
        check(
            'a command cut by its context ends at once with what it printed',
            false,
            'it ended by itself',
        );
    } catch (error) {
        const said = (error as Error & { ran?: { output: string } }).ran;
        const took = performance.now() - began;
        check(
            'a command cut by its context ends at once with what it printed',
            said?.output === 'before\n' && took < 5000,
            `${JSON.stringify(said)} after ${took} ms`,
        );
    }
    const blob = Buffer.alloc((1 << 20) + 333);
    for (let i = 0; i < blob.length; i += 1) {
        blob[i] = (i * 7) & 0xff;
    }
    const stored = await shell.run(
        ['sh', '-c', 'cat > blob.bin && sha256sum blob.bin'],
        blob,
        1 << 20,
    );
    check(
        'a MiB and more crosses stdin byte for byte',
        stored.output.startsWith(sum(blob)),
        stored.output,
    );
    const back = await shell.run(
        [
            'sh',
            '-c',
            String.raw`cat blob.bin | od -An -v -tx1 | tr -d " \n" | head -c 64; rm blob.bin`,
        ],
        Buffer.alloc(0),
        1 << 20,
    );
    check(
        'and it comes back as it went',
        back.output === blob.subarray(0, 32).toString('hex'),
        back.output,
    );
    shell.close();
    const owners = await ownersSsh(sshd, key);
    for (const o of owners) {
        check(o.name, o.ok, o.detail);
    }
    return { failed, lines };
};

const ownersSsh = async (
    sshd: Sshd,
    key: ReturnType<typeof deviceKey>,
): Promise<{ detail: string; name: string; ok: boolean }[]> => {
    const folder = mkdtempSync(join(tmpdir(), 't0-ssh-owner-'));
    const hostKey = sshd.hostLine.split(' ').slice(0, 2).join(' ');
    writeFileSync(join(folder, 'device.pub'), `${key.line}\n`, { mode: 0o600 });
    writeFileSync(join(folder, 'known_hosts'), `[${sshd.host}]:${sshd.port} ${hostKey}\n`, {
        mode: 0o600,
    });
    const results: { detail: string; name: string; ok: boolean }[] = [];
    for (const step of [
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
    ]) {
        const socket = join(folder, 'agent.sock');
        rmSync(socket, { force: true });
        const server = createServer(
            (connection) =>
                void serveAgent(connection, key, (line) => step.pinned && line === hostKey),
        );
        await new Promise<void>((resolve) => server.listen(socket, resolve));
        const before = key.signed();
        const run = Bun.spawn(
            [
                '/usr/bin/ssh',
                '-F',
                '/dev/null',
                '-p',
                String(sshd.port),
                '-l',
                sshd.user,
                '-o',
                `IdentityAgent=${socket}`,
                '-o',
                `IdentityFile=${folder}/device.pub`,
                '-o',
                'IdentitiesOnly=yes',
                '-o',
                'PasswordAuthentication=no',
                '-o',
                'KbdInteractiveAuthentication=no',
                '-o',
                'BatchMode=yes',
                '-o',
                `UserKnownHostsFile=${folder}/known_hosts`,
                '-o',
                'GlobalKnownHostsFile=none',
                '-o',
                'StrictHostKeyChecking=yes',
                '-o',
                'HostKeyAlgorithms=ssh-ed25519',
                '-o',
                'ForwardAgent=no',
                '-o',
                'UpdateHostKeys=no',
                '-T',
                sshd.host,
                '--',
                ...step.words,
            ],
            { env: { HOME: folder, PATH: '/usr/bin:/bin' }, stderr: 'pipe', stdout: 'pipe' },
        );
        const exit = await run.exited;
        const said = await new Response(run.stderr).text();
        server.close();
        results.push({
            detail: `ssh exited ${exit}, ${key.signed() - before} signatures; said ${JSON.stringify(said.slice(0, 200))}`,
            name: step.name,
            ok: exit === step.exit && key.signed() > before === step.signed,
        });
    }
    rmSync(folder, { force: true, recursive: true });
    return results;
};
