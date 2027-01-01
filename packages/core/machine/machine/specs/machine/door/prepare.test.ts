import { spawn, spawnSync } from 'node:child_process';
import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { differs, forbidden, placed, prepare } from '../../../internal/domain/door.ts';

const sockets = ['engine.sock', 'pipe.sock', 'agent.sock'];

// value: a home a real shell prepares the door of, and the folder of its door.
function guest() {
    const home = mkdtempSync(join(tmpdir(), 'spwn-door-'));
    const folder = join(home, prepare()[4] ?? '');
    const [shell = '', ...words] = prepare();
    return {
        folder,
        home,
        prepared: () =>
            spawnSync(shell, words, {
                encoding: 'utf8',
                env: { HOME: home, PATH: process.env.PATH },
                timeout: 20_000,
            }),
        [Symbol.dispose]: () => {
            rmSync(home, { force: true, recursive: true });
        },
    };
}

const begun = (pid: number): string =>
    spawnSync('ps', ['-o', 'lstart=', '-p', String(pid)], {
        encoding: 'utf8',
        env: { LC_ALL: 'C', PATH: process.env.PATH },
    })
        .stdout.trim()
        .split(/\s+/u)
        .join(' ');

// value: a process that waits under the name of sshd's own.
async function standIn(home: string) {
    const name = join(home, 'sshd-session');
    symlinkSync(process.execPath, name);
    const child = spawn(name, ['-e', 'console.log(1); setTimeout(() => {}, 30000)'], {
        stdio: ['ignore', 'pipe', 'ignore'],
    });
    const ended = new Promise<null | string>((resolve) => {
        child.on('exit', (_code, signal) => {
            resolve(signal);
        });
    });
    await new Promise((resolve) => {
        child.stdout.once('data', resolve);
    });
    return { ended, kill: () => child.kill(), pid: child.pid ?? 0 };
}

describe('prepare', () => {
    test('a folder others read is made private, and left sockets are removed', () => {
        // Given - a folder open to all, with the sockets of an opening before
        using home = guest();
        mkdirSync(home.folder, { mode: 0o755, recursive: true });
        for (const name of sockets) {
            writeFileSync(join(home.folder, name), 'left');
        }

        // When - the door is prepared
        const { status, stdout } = home.prepared();

        // Then - the folder is the user's alone, the files are gone, and the path is said
        expect(status).toBe(0);
        expect(lstatSync(home.folder).mode % 0o1000).toBe(0o700);
        expect(sockets.filter((name) => existsSync(join(home.folder, name)))).toStrictEqual([]);
        expect(placed(stdout)).toEndWith('/door/engine.sock');
    });

    test('a folder that leads elsewhere is refused', () => {
        // Given - a link in the place of the folder
        using home = guest();
        mkdirSync(join(home.folder, '..'), { recursive: true });
        symlinkSync(home.home, home.folder);

        // When - the door is prepared
        const { status } = home.prepared();

        // Then - it fails
        expect(status).not.toBe(0);
    });

    test('the process of sshd noted by the opening before is ended, one begun at another instant is not', async () => {
        // Given - a process of that name, noted as begun at another instant
        using home = guest();
        mkdirSync(home.folder, { recursive: true });
        const old = await standIn(home.home);
        const held = join(home.folder, 'held');
        writeFileSync(held, `${old.pid}\nMon Jan 1 00:00:00 2001\n`);

        // When - the door is prepared, then again with its own instant noted
        home.prepared();
        const spared = begun(old.pid);
        writeFileSync(held, `${old.pid}\n${begun(old.pid)}\n`);
        home.prepared();

        // Then - only the second ended it
        expect(spared).not.toBe('');
        await expect(old.ended).resolves.toBe('SIGTERM');
    });

    test('a process that is none of sshd is never ended', () => {
        // Given - the number and the instant of this very proof
        using home = guest();
        mkdirSync(home.folder, { recursive: true });
        writeFileSync(join(home.folder, 'held'), `${process.pid}\n${begun(process.pid)}\n`);

        // When - the door is prepared
        const { status } = home.prepared();

        // Then - the proof still runs
        expect(status).toBe(0);
    });

    test.each([
        [`admin 700 Directory\n${'admin 600 Socket\n'.repeat(3)}`, undefined],
        [`admin 700 directory\n${'admin 600 socket\n'.repeat(3)}`, undefined],
        ['admin 700 directory\n', 'its engine.sock in the machine reads ``'],
    ])('what macOS and Linux read back is told apart from nothing', (output, wrong) => {
        // Given - what `stat` printed
        // When - it is read
        // Then - only a whole answer is right
        expect(differs(output)).toBe(wrong);
    });

    test.each([
        ['allowtcpforwarding yes\nallowstreamlocalforwarding all\ndisableforwarding no', undefined],
        ['allowtcpforwarding remote\nallowstreamlocalforwarding remote', undefined],
        ['allowtcpforwarding local', 'allowtcpforwarding local'],
        ['allowstreamlocalforwarding no', 'allowstreamlocalforwarding no'],
        ['disableforwarding yes', 'disableforwarding yes'],
    ])('the setting of sshd that refuses is named: %s', (output, line) => {
        // Given - what sshd says it allows
        // When - it is read
        const said = forbidden(output);

        // Then - the line that refuses is the cause, none when all allow
        expect(said).toBe(
            line === undefined
                ? undefined
                : `the SSH server of the machine forbids it: \`${line}\``,
        );
    });
});
