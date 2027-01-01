import { spawn, spawnSync } from 'node:child_process';
import {
    chmodSync,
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

import {
    allowed,
    differs,
    forbidden,
    placed,
    prepare,
    told,
    waitAfter,
} from '../../../internal/domain/door.ts';

const sockets = ['engine.sock', 'pipe.sock', 'agent.sock'];

// value: a home a real shell prepares the door of, and the folder of its door.
function guest() {
    const home = mkdtempSync(join(tmpdir(), 'spwn-door-'));
    const folder = join(home, prepare()[4] ?? '');
    const [shell = '', ...words] = prepare();
    return {
        folder,
        home,
        prepared: (programs = '') =>
            spawnSync(shell, words, {
                encoding: 'utf8',
                env: { HOME: home, PATH: `${programs}:${process.env.PATH}` },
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
        detached: true,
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
        // Given - a folder made, then open to all, with the sockets of an opening before
        using home = guest();
        home.prepared();
        chmodSync(home.folder, 0o755);
        for (const name of sockets) {
            writeFileSync(join(home.folder, name), 'left');
        }

        // When - the door is prepared
        const { status, stdout } = home.prepared();

        // Then - the folder is the user's alone, the files are gone, and the path is said
        expect(status).toBe(0);
        expect(
            [home.folder, join(home.folder, '..')].map((path) => lstatSync(path).mode % 0o1000),
        ).toStrictEqual([0o700, 0o700]);
        expect(sockets.filter((name) => existsSync(join(home.folder, name)))).toStrictEqual([]);
        expect(placed(stdout)).toEndWith('/door/engine.sock');
    });

    test('a folder that leads elsewhere is refused', () => {
        // Given - a link in the place of the folder
        using home = guest();
        mkdirSync(join(home.folder, '..'), { recursive: true });
        symlinkSync(home.home, home.folder);

        // When - the door is prepared
        const { status, stderr } = home.prepared();

        // Then - it fails, and says why
        expect(status).not.toBe(0);
        expect(stderr).toBe('the folder of its door leads elsewhere\n');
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
        const spared = await Promise.race([old.ended, Bun.sleep(200).then(() => 'spared')]);
        writeFileSync(held, `${old.pid}\n${begun(old.pid)}\n`);
        home.prepared();

        // Then - only the second ended it
        expect(spared).toBe('spared');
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

    test('a note of the opening before that is no number ends nothing', async () => {
        // Given - a group of processes noted in the place of one, in a guest whose `ps` takes anything for sshd's
        using home = guest();
        mkdirSync(home.folder, { recursive: true });
        const programs = join(home.home, 'programs');
        mkdirSync(programs);
        writeFileSync(join(programs, 'ps'), '#!/bin/sh\necho sshd\n', { mode: 0o755 });
        const other = await standIn(home.home);
        writeFileSync(join(home.folder, 'held'), `-${other.pid}\nsshd\n`);

        // When - the door is prepared
        home.prepared(programs);

        // Then - the group still runs
        const spared = await Promise.race([other.ended, Bun.sleep(200).then(() => 'spared')]);
        other.kill();
        expect(spared).toBe('spared');
    });

    test.each([
        ['/home/admin', '', true],
        ['home/admin', '', false],
        ['/home/admin', '/../other', false],
        ['/tmp/\u001B[2J', '', false],
        ['/tmp/\u202E', '', false],
        ['/tmp/one\n/two', '', false],
    ])('the socket goes only where a guest said in plain letters: %j', (home, after, right) => {
        // Given - what the guest answered
        const said = `${home}/${prepare()[4]}/${prepare()[5]}${after}`;

        // When - it is read
        const path = placed(`${said}\n`);

        // Then - it is that path, or none
        expect(path).toBe(right ? said : undefined);
    });

    test('what a guest wrote is said on one line, its control letters drawn, and cut', () => {
        // Given - an answer that clears a screen, hides its order and never ends
        const wrote = `\u001B[2J all\n good \u202E${'x'.repeat(5000)}`;

        // When - it is said alone, all control letters, as its folder, and as a setting of its sshd
        const said = [
            told(wrote),
            told('\u001B'.repeat(300)),
            differs(wrote) ?? '',
            forbidden(`disableforwarding ${wrote.replace('\n', '')}`) ?? '',
        ];

        // Then - each is short, and holds no letter that moves anything
        expect(said[0]).toStartWith(String.raw`\u{1b}[2J all good \u{202e}xxx`);
        expect(said.slice(0, 2).map((one) => one.length)).toStrictEqual([300, 300]);
        expect(said.every((one) => one.length < 400 && !/[\p{Cc}\p{Cf}]/u.test(one))).toBe(true);
    });

    test('the waits grow to five minutes, and the settings are read for the user of the door', () => {
        // Given - openings that failed one, nine and a thousand times in a row
        // When - each next wait is asked
        const waits = [1, 9, 1000].map((failed) => waitAfter(failed));

        // Then - none is longer than five minutes, and sshd says what it allows that very user from here
        expect(waits).toStrictEqual([1000, 256_000, 300_000]);
        expect(allowed.command.args).toStrictEqual([
            '-T',
            '-C',
            'user=admin,host=localhost,addr=127.0.0.1',
        ]);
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
