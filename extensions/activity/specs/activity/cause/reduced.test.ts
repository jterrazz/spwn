import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { linuxPrograms, macPrograms } from '../../../internal/domain/programs.ts';
import { linuxReduced, macReduced } from '../../../internal/domain/reducing.ts';

const secret = 'words-a-person-typed';

// value: what a machine's own shell says once it reduced what it read there.
function reducedBy(script: string, read: string): string {
    const ran = spawnSync('/bin/sh', ['-c', script], {
        encoding: 'utf8',
        env: { LC_ALL: 'C', PATH: '/usr/bin:/bin', nl: '\n' },
        input: read,
    });
    return `${ran.stdout}${ran.stderr}`;
}

// value: a process of a Mac: its share of one processor, the name its kernel holds and the path it says.
type Process = readonly [share: string, kernel: string, path: string];

function onMac(...processes: readonly Process[]): string {
    const lists = [
        ...processes.map((one, at) => `s ${String(at + 10)} ${one[0]}`),
        ...processes.map((one, at) => `k ${String(at + 10)} ${one[1]}`),
        ...processes.map((one, at) => `p ${String(at + 10)} ${one[2]}`),
    ];
    return reducedBy(macReduced, `${lists.join('\n')}\n`);
}

// value: a process as `grep` prints its `/proc/<pid>/stat`, by what it has used of the processors.
function stat(pid: number, comm: string, ticks: number, state = 'S'): string {
    const line = `${String(pid)} (${comm}) ${state} 1 1 1 0 -1 0 0 0 0 0 ${String(ticks)} 0 0 0 20 0 1 0 ${String(pid)}`;
    return line
        .split('\n')
        .map((each) => `/proc/${String(pid)}/stat:${each}`)
        .join('\n');
}

// value: what a Linux machine of two processors reads of itself in one look.
function look(figures: readonly number[], ...processes: readonly string[]): string {
    const [used = 0, idle = 0, begun = 0, blocked = 0] = figures;
    const own = `cpu  ${String(used)} 0 0 ${String(idle)} 0 0 0 0 0 0\ncpu0 1 0\ncpu1 1 0`;
    const counts = `processes ${String(begun)}\nprocs_blocked ${String(blocked)}`;
    return [own, counts, ...processes].join('\n');
}

const folders: string[] = [];

// value: a folder of the test's own, taken away after it.
function scratch(): string {
    const folder = mkdtempSync(join(tmpdir(), 'activity-'));
    folders.push(folder);
    return folder;
}

// value: a process of a Linux machine that shows itself in `root`, by the file it runs.
function runs(root: string, pid: number, executable: string): void {
    mkdirSync(join(root, String(pid)));
    symlinkSync(executable, join(root, String(pid), 'exe'));
}

describe('reduced', () => {
    afterEach(() => {
        for (const folder of folders.splice(0)) {
            rmSync(folder, { force: true, recursive: true });
        }
    });

    // invariant: `ps` prints the first word a process was started with as it was written, which is no path to believe.
    test.each([
        ['an argument', 'sleep', `/tmp/x/sleep --password=${secret}`],
        ['a longer name and an argument', 'perl', '/usr/bin/perl-secret.pl --pw=x'],
        ['two arguments', 'node', '/usr/local/bin/node --inspect --token=abc'],
        ['an app in an argument', 'tool', `/bin/tool --key=${secret} /x/${secret}.app/x/tool`],
        ['a name cut by the kernel', 'a-tool-with-a-lo', '/bin/a-tool-with-a-long-name --pw=x'],
    ])(
        "a Mac says the kernel's name of a process that wrote %s where its path was",
        (_, kernel, path) => {
            // Given - that process, at work

            // Then - the Mac itself says the kernel's name alone
            expect(onMac(['50.0', kernel, path])).toBe(`50.0 ${kernel}\n`);
        },
    );

    test('a Mac groups the helpers of an app under the name of its folder', () => {
        // Given - an app on the disk and its helper, whose name the kernel cuts, and a virtual machine
        const app = join(scratch(), 'Google Chrome.app');
        mkdirSync(app);
        const helper = 'Google Chrome Helper';
        const machine = 'com.apple.Virtualization.VirtualMachine';

        // When - the Mac reduces them
        const said = onMac(
            ['200.0', 'Google Chrome', `${app}/Contents/MacOS/Google Chrome`],
            ['100.0', helper.slice(0, 16), `${app}/Helpers/${helper}.app/Contents/MacOS/${helper}`],
            ['40.0', machine.slice(0, 16), `/System/X.xpc/Contents/MacOS/${machine}`],
            ['0.0', 'idle', '/bin/idle'],
        );

        // Then - names a person knows, out of four processors, and no path left the Mac
        expect(said).not.toContain('/');
        expect(macPrograms(`cores 4\n${said}`)).toStrictEqual({
            over: 60,
            programs: [
                { name: 'Google Chrome', processes: 2, share: 75 },
                { name: 'Virtual machine', processes: 1, share: 10 },
            ],
            unnamed: 0,
            used: 85,
        });
    });

    test('a process of a Mac whose name holds a line break names no other process', () => {
        // Given - process 10, whose name goes on as a line of process 11
        const said = onMac(['90.0', 'a\nk 11 Finder', './a'], ['10.0', 'node', '/bin/node']);

        // Then - it is said by its own first line, and process 11, of two names, by none
        expect(said.split('\n').toSorted()).toStrictEqual(['', '10.0 ', '90.0 a']);
    });

    test('a Linux machine says each program by its executable, else by the first word of its name, and no path leaves it', () => {
        // Given - two processes of node, one replaced on the disk, and one with no executable to say
        const root = scratch();
        runs(root, 10, '/home/me/private/node');
        runs(root, 11, '/home/me/private/node (deleted)');
        const title = `npm run ${secret}`;
        const before = [stat(10, 'Main', 50), stat(11, 'Main', 50), stat(12, title, 0)];
        const after = [stat(10, 'Main', 150), stat(11, 'Main', 150), stat(12, title, 60)];
        const read = `${look([100, 1000, 5], ...before)}\n--\n${look([500, 1000, 35], ...after)}\n`;

        // When - the machine reduces them
        const said = reducedBy(linuxReduced(root), read);

        // Then - names alone, and shares of all it did
        expect(said.split('\n').toSorted()).toStrictEqual(
            ['', '100 node', '100 node', '60 npm', 'cpu 400 0 30 0 2'].toSorted(),
        );
        expect(linuxPrograms(said)).toStrictEqual({
            begun: 10,
            missed: 35,
            over: 3,
            programs: [
                { name: 'node', processes: 2, share: 50 },
                { name: 'npm', processes: 1, share: 15 },
            ],
            unnamed: 0,
            used: 100,
            waits: 0,
        });
    });

    test('a file of Linux whose name holds a line break, or a process that says one, forges no other process', () => {
        // Given - an executable and a process that both go on as another line
        const root = scratch();
        runs(root, 10, '/tmp/tool\n999 Finder');
        const broken = 'x\n--\n7 (Finder) S';
        const read = [
            look([0, 0], stat(10, 'tool', 0), stat(11, broken, 0)),
            '--',
            look([100, 0], stat(10, 'tool', 60), stat(11, broken, 40)),
        ].join('\n');

        // Then - each is one process, by its own first line
        const said = reducedBy(linuxReduced(root), `${read}\n`).split('\n');
        expect(said.toSorted()).toStrictEqual(['', '40 x', '60 tool', 'cpu 100 0 0 0 2']);
    });

    test('a number given again is another process, and one that waits on a disk is counted at each look', () => {
        // Given - process 10 replaced between the looks, and one that waits
        const again = stat(10, 'new', 30).replace(/ 10$/u, ' 77');
        const waiting = stat(11, 'dd', 0, 'D');
        const before = look([0, 0], stat(10, 'old', 900), waiting);
        const read = `${before}\n--\n${look([100, 0, 0, 3], again, waiting)}\n`;
        const root = scratch();

        // Then - it is weighed by what it did itself, and the waits are the most either count says
        expect(reducedBy(linuxReduced(root), read)).toBe('cpu 100 0 0 4 2\n30 new\n');
    });
});
