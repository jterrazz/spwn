import {
    existsSync,
    mkdirSync,
    readdirSync,
    readlinkSync,
    statfsSync,
    writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';

import type { Declared } from '../cell.ts';
import { currentRun, listingFolder, openCell } from '../cell.ts';

// value: the subjects the rules are asked through: a shell's words, and the fixtures beside this file.
const folderSubject = join(import.meta.dir, '__fixtures__/folder.ts');
const listenSubject = join(import.meta.dir, '__fixtures__/listen.ts');
const opensSubject = join(import.meta.dir, '__fixtures__/opens.ts');
const shell = async (script: string, declared?: Declared) =>
    await openCell(['/bin/sh', '-c', script], declared);

// value: the guest's processes whose pid namespace is the one given.
const inNamespace = (namespace: string): readonly string[] =>
    readdirSync('/proc')
        .filter((name) => /^\d+$/u.test(name))
        .filter((pid) => {
            try {
                return readlinkSync(`/proc/${pid}/ns/pid`) === namespace;
            } catch {
                return false;
            }
        });

// value: the guest's free bytes on the file system of `/var/tmp`, where a run's image lives.
const free = (): number => {
    const said = statfsSync('/var/tmp');
    return said.bavail * said.bsize;
};

const refused = (code: number): string => (code === 0 ? 'done' : 'refused');

// value: the harness a written file of tier R declares with, by its whole path, since the file stands in the run.
const harness = join(import.meta.dir, '../../index.ts');

// value: a file of tier R written in the run's image with the body given, then run by bun test as make real runs it.
function declaredRun(name: string, body: string): { code: number; said: string } {
    const folder = join(currentRun(), 'ran', 'probe-listing', name);
    mkdirSync(folder, { recursive: true });
    const file = join(folder, `${name}.real.test.ts`);
    writeFileSync(file, `import { real } from '${harness}';\n${body}\n`);
    const done = Bun.spawnSync([process.execPath, 'test', file], {
        cwd: join(import.meta.dir, '../../../../../..'),
        timeout: 60_000,
    });
    return { code: done.exitCode, said: done.stderr.toString() };
}

const unlisted = 'declares no test in';

// invariant: the rules of a cell, each asked from the guest that opens it, in a run `make real` began on a marked
// Linux guest; a cell is the subject's whole bin, and nothing of it is left on the guest after.
describe('cell', () => {
    test('a listing run opens no cell, from a declared file or by asking for one', () => {
        // Given - a listing folder of the run, and two programs started in it, each bounded in time
        const folder = join(currentRun(), 'ran', 'probe', listingFolder);
        mkdirSync(folder, { recursive: true });
        const declared = join(
            import.meta.dir,
            '../../../../specs/cell/declared/declared.real.test.ts',
        );
        const listed = Bun.spawnSync(
            [process.execPath, 'test', declared, '-t', '^spwn-sandbox-listing$'],
            { cwd: folder, timeout: 30_000 },
        );
        const asked = Bun.spawnSync([process.execPath, opensSubject], {
            cwd: folder,
            timeout: 30_000,
        });

        // Then - the listing ended by itself having run no test, and the ask is refused before any cell
        expect(listed.signalCode).toBeUndefined();
        expect(listed.stderr.toString()).toContain(
            'matched 0 tests. Searched 1 file (skipping 2 tests)',
        );
        expect(asked.signalCode).toBeUndefined();
        expect(asked.stderr.toString()).toContain(
            'refused: a listing run lists names and opens no cell',
        );
    });

    test('a folder a test holds is refused on the overlay and on a memory file system, and taken on /tmp', async () => {
        // Given - the bind check asked of the cell's /tmp, of /etc on the overlay and of /run on its tmpfs
        const kept = await openCell([process.execPath, folderSubject, '/tmp']);
        const overlaid = await openCell([process.execPath, folderSubject, '/etc']);
        const run = await openCell([process.execPath, folderSubject, '/run']);

        // Then - /tmp is handed back, the two others are refused with the sentence that says why
        expect([kept.code, kept.stdout]).toStrictEqual([0, '/tmp\n']);
        expect(overlaid.code).not.toBe(0);
        expect(overlaid.stderr).toContain('refused: /etc is on overlay');
        expect(run.code).not.toBe(0);
        expect(run.stderr).toContain('refused: /run is on tmpfs');
    });

    test('the subject is never the first process, and what it starts holds no ignored or blocked signal', async () => {
        // Given - a subject that says its pid, the first process's name, and a grandchild's signal masks
        const said = await shell(
            'echo "$$"; cat /proc/1/comm; sh -c "grep -E \'^Sig(Ign|Blk):\' /proc/self/status"',
        );

        // Then - it is not 1, the first is the init, and the grandchild ignores and blocks nothing
        const [pid, first, blocked, ignored] = said.stdout.trim().split('\n');
        expect(said.code).toBe(0);
        expect(Number(pid)).not.toBe(1);
        expect(first).toBe('init');
        expect(ignored).toBe('SigIgn:\t0000000000000000');
        expect(blocked).toBe('SigBlk:\t0000000000000000');
    });

    test('an orphan is handed to the init, which reaps it', async () => {
        // Given - a subject whose child leaves a grandchild behind that says its parent, then counts the dead not reaped
        const said = await shell(
            'sh -c "(sleep 0.2; cut -d\' \' -f4 /proc/self/stat) &"; sleep 0.6; grep -l "^State:.Z" /proc/[0-9]*/status | wc -l',
        );

        // Then - the orphan's parent is the init, and no process is left dead and unreaped
        expect(said.code).toBe(0);
        expect(said.stdout).toBe('1\n0\n');
    });

    test('a signal to the subject from outside the init reaches it, and its code is the cell end', async () => {
        // Given - a subject that ends itself by SIGINT to its own group
        const said = await shell('kill -INT 0; sleep 5');

        // Then - the cell ends with 128 and the signal
        expect(said.code).toBe(130);
    });

    test('root in a cell that signals the init is ignored by it, as by any first process', async () => {
        // Given - root sending the init the signals it forwards when they come from outside
        const said = await shell(
            'kill -TERM 1; kill -INT 1; kill -HUP 1; kill -QUIT 1; sleep 0.3; echo alive',
            { as: 'root' },
        );

        // Then - the subject lives on and ends by itself
        expect([said.code, said.stdout]).toStrictEqual([0, 'alive\n']);
    });

    test('a cell that outlives the limit it declares is ended, and says so by its code', async () => {
        // Given - a subject that sleeps far past the two seconds its cell declares
        const said = await shell('sleep 60', { limit: 2 });

        // Then - the time bound ended it with timeout's code, long before the sleep would have
        expect(said.code).toBe(124);
        expect(said.ms).toBeLessThan(15_000);
    });

    test('root in a cell cannot climb out of it, set the clock, make a device or mount anything', async () => {
        // Given - a mark on the run's image, root climbing out by a second chroot, and root mounting what it may not
        const run = currentRun();
        writeFileSync(join(run, 'escape-mark'), 'outside\n');
        const written = `/var/tmp/spwn-escaped-${basename(run)}`;
        const climbed = await shell(
            `perl -e 'mkdir "/x"; chroot "/x"; chdir ".." for 1 .. 64; chroot "."; exit(-e "${run}/escape-mark" ? 0 : 3)'`,
            { as: 'root' },
        );
        const clock = await shell('date -s "@$(date +%s)"', { as: 'root' });
        const device = await shell('mknod /tmp/device c 1 3', { as: 'root' });
        const disk = await shell(
            `mkdir /tmp/devices /tmp/disk && mount -t devtmpfs spwn /tmp/devices || exit 3; for part in /tmp/devices/[vsn]*; do mount "$part" /tmp/disk 2>/dev/null && touch "/tmp/disk${written}"; umount /tmp/disk 2>/dev/null; done; exit 0`,
            { as: 'root' },
        );
        const writable = await shell('mount -o remount,bind,rw /proc/sys', { as: 'root' });
        const fresh = await shell(
            'mkdir /tmp/proc && mount -t proc proc /tmp/proc && test -w /tmp/proc/sysrq-trigger',
            { as: 'root' },
        );
        const groups = await shell(
            'mkdir /tmp/groups && mount -t cgroup2 spwn /tmp/groups && echo max >"/tmp/groups$(cut -d: -f3 /proc/self/cgroup)/memory.max"',
            { as: 'root' },
        );

        // Then - the mark is out of reach, the clock, the device and every mount are refused, the guest's disk unwritten
        expect({
            clock: refused(clock.code),
            device: refused(device.code),
            disk: disk.code === 3 ? 'refused' : 'mounted',
            fresh: refused(fresh.code),
            groups: refused(groups.code),
            mark: climbed.code === 3 ? 'out of reach' : 'reached',
            writable: refused(writable.code),
            written: existsSync(written),
        }).toStrictEqual({
            clock: 'refused',
            device: 'refused',
            disk: 'refused',
            fresh: 'refused',
            groups: 'refused',
            mark: 'out of reach',
            writable: 'refused',
            written: false,
        });
    });

    test('a declared user is reached by su, and sudo takes her password on its input', async () => {
        // Given - root in a cell becoming alice by su, and alice asking sudo with her password on stdin
        const said = await shell(
            String.raw`su alice -c "id -un; echo throwaway | sudo -S -p \"\" -k id -un"`,
            {
                as: 'root',
                users: [{ name: 'alice', password: 'throwaway', sudoers: 'alice ALL=(ALL) ALL\n' }],
            },
        );

        // Then - su made her, and sudo took her password and made root
        expect([said.code, said.stdout]).toStrictEqual([0, 'alice\nroot\n']);
    });

    test('a cell root bounded at 64 MiB fills, and a flood of /tmp leaves the guest its free space', async () => {
        // Given - the guest's free space, a flood of the overlay's root and one of /tmp until each is full
        const before = free();
        const root = await shell('dd if=/dev/zero of=/var/flood bs=1M count=200 2>&1', {
            as: 'root',
        });
        const held = await shell(
            'dd if=/dev/zero of=/tmp/flood bs=4M oflag=direct 2>&1; echo written',
        );

        // Then - the root is full at its bound, /tmp at the image's, and the guest has its space back after
        expect(root.code).not.toBe(0);
        expect(root.stdout).toContain('No space left on device');
        expect(held.stdout).toContain('No space left on device');
        expect(Math.abs(free() - before)).toBeLessThan(512 * 1024 * 1024);
    }, 120_000);

    test('two cells listen on the same port of their own loopback at once, and the guest sees neither', async () => {
        // Given - two cells at once, each listening on 127.0.0.1:2222 and dialing itself
        const both = Promise.all([
            openCell([process.execPath, listenSubject, 'first']),
            openCell([process.execPath, listenSubject, 'second']),
        ]);
        await Bun.sleep(800);
        const guest = await Bun.connect({
            hostname: '127.0.0.1',
            port: 2222,
            socket: { data: () => undefined },
        }).then(
            (socket) => {
                socket.end();
                return 'open';
            },
            () => 'closed',
        );
        const [first, second] = await both;

        // Then - each heard itself, and the guest's own port is closed
        expect([first.code, first.stdout]).toStrictEqual([0, 'first\n']);
        expect([second.code, second.stdout]).toStrictEqual([0, 'second\n']);
        expect(guest).toBe('closed');
    });

    test('a declared user and its sudoers live in the cell alone, and sudo is refused to whoever is not declared', async () => {
        // Given - a cell with alice, her password and her sudoers, and the subject undeclared
        const said = await shell(
            'id -un alice; sudo -n -u alice sudo -n true && echo alice-may; sudo -n true || echo subject-may-not',
            {
                users: [
                    {
                        name: 'alice',
                        password: 'throwaway',
                        sudoers: 'alice ALL=(ALL) NOPASSWD: ALL\n',
                    },
                ],
                as: 'user',
            },
        );
        const rooted = await shell('sudo -n -u alice sudo -n true && echo alice-may', {
            users: [{ name: 'alice', sudoers: 'alice ALL=(ALL) NOPASSWD: ALL\n' }],
            as: 'root',
        });

        // Then - alice exists and may in the cell, the subject may not, and the guest knows no alice after
        expect(said.stdout).toBe('alice\nsubject-may-not\n');
        expect(rooted.stdout).toBe('alice-may\n');
        expect(Bun.spawnSync(['getent', 'passwd', 'alice']).exitCode).toBe(2);
        expect(existsSync('/etc/sudoers.d/alice')).toBe(false);
    });

    test('the subject has the environment, mask and limits of the test that opened it, and nothing of sudo', async () => {
        // Given - what the test's own process tree says, and what the subject says
        const outside = Bun.spawnSync([
            '/bin/sh',
            '-c',
            'umask; ulimit -Sn; ulimit -Hn; echo "$HOME"',
        ]).stdout.toString();
        const said = await shell(
            'umask; ulimit -Sn; ulimit -Hn; echo "$HOME"; env | grep -c "^SUDO_" || true',
        );

        // Then - the same, and no SUDO_ name
        expect(said.stdout).toBe(`${outside}0\n`);
    });

    test('a cell leaves no process, folder or group behind, even one the subject left in a session of its own', async () => {
        // Given - a subject that leaves a sleeper in its own session and says its pid namespace
        const said = await shell('setsid sleep 600 & readlink /proc/self/ns/pid');
        const namespace = said.stdout.trim();

        // Then - no process of the guest is in that namespace, and the cell's folder and group are gone
        expect(namespace).toMatch(/^pid:\[\d+\]$/u);
        expect(inNamespace(namespace)).toStrictEqual([]);
        expect(existsSync(said.cell)).toBe(false);
        const group = join('/sys/fs/cgroup/spwn-r', basename(currentRun()), basename(said.cell));
        expect(existsSync(group)).toBe(false);
    });

    test('a file of tier R whose body throws after declaring a test fails, never passing having run nothing', () => {
        // Given - a body that declares one test, then throws
        const said = declaredRun(
            'throws',
            "real.describe('throws', { on: ['linux'] }, () => {\n    test('one', () => {});\n    throw new Error('the body broke');\n});",
        );

        // Then - the file fails, saying no name was listed
        expect([said.code === 0, said.said.includes(unlisted)]).toStrictEqual([false, true]);
    });

    test('a file of tier R whose body declares no test fails', () => {
        // Given - a body with no test in it
        const said = declaredRun('empty', "real.describe('empty', { on: ['linux'] }, () => {});");

        // Then - the file fails, saying no name was listed
        expect([said.code === 0, said.said.includes(unlisted)]).toStrictEqual([false, true]);
    });

    test('a describe of tier R inside another describe fails its file', () => {
        // Given - real.describe declared inside a describe of bun test
        const said = declaredRun(
            'nested',
            "describe('outer', () => {\n    real.describe('nested', { on: ['linux'] }, () => {\n        test('one', () => {});\n    });\n});",
        );

        // Then - the file fails, saying no name was listed
        expect([said.code === 0, said.said.includes(unlisted)]).toStrictEqual([false, true]);
    });

    test('a describe of tier R declared on no system fails its file', () => {
        // Given - real.describe declared on an empty list of systems
        const said = declaredRun(
            'nowhere',
            "real.describe('nowhere', { on: [] }, () => {\n    test('one', () => {});\n});",
        );

        // Then - the file fails, saying it is declared on no system
        expect([
            said.code === 0,
            said.said.includes('refused: nowhere is declared on no system'),
        ]).toStrictEqual([false, true]);
    });
});
