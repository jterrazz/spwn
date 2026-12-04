import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import {
    alive,
    answers,
    endedWithin,
    homed,
    opened,
    pidOf,
    placed,
    soon,
    theirs,
    told,
    unmade,
} from '../__setup__/homes.ts';
import { identityOf, inventory, listening, moved } from '../__setup__/kept.ts';

afterAll(async () => {
    await unmade();
});

// value: the looking calls of the pages the desktop draws from the engine that the shipped engine composes: its
// status, what needs the owner, and the permissions of this Mac.
const looking = [['status'], ['needs', 'list'], ['permissions', 'list']] as const;

// value: the one line the desktop asks to draw the Overview of every machine, on a connection of its own.
const overviewOfEvery = '{"call":"pages.read","input":{"page":"machine/overview"}}';

// value: what the door says of a program it was handed by a name no folder of its PATH holds.
const unfound = 'nor a name on the path';

// value: a home seeded with what another program and the owner keep in it: another program's state with its socket,
// a command of its own in `~/.local/bin`, its data and settings, the owner's ssh configuration and shell file.
function seeded(home: string): void {
    theirs(join(home, '.local', 'state', 'other'));
    for (const [name, content, mode] of [
        ['.local/share/other/machines.json', '[]\n', 0o600],
        ['.local/bin/other', '#!/bin/sh\nexit 0\n', 0o755],
        ['.config/other/settings.yaml', 'theme: dark\n', 0o600],
        ['.ssh/config', 'Host dev\n  HostName 10.0.0.2\n', 0o600],
        ['.zshrc', 'export EDITOR=vi\n', 0o644],
    ] as const) {
        mkdirSync(join(home, name, '..'), { mode: 0o700, recursive: true });
        writeFileSync(join(home, name), content, { mode });
    }
}

// value: every run the engine makes on a Mac while it is only looked at, by its words, each a read that changes
// nothing: on This Mac the signed-in accounts, the disk, the power, the clock, the home, the jobs, the kernel, the
// listeners, the processors, the load, the memory and the disks' counters; and the same reads in a machine, through a
// login. The released Spwn's list of its machines is no read of the port: no released Spwn is a concept of it (plan
// amendment 71).
const readsOnAMac: readonly (readonly string[])[] = [
    ['gh', 'api', 'user', '--jq', '.login'],
    ['npm', 'whoami', '--logs-max=0'],
    ['df', '-Pk', '/'],
    ['df', '-Pk', '/System/Volumes/Data'],
    ['pmset', '-g', 'batt'],
    ['date', '-u', '+%Y-%m-%dT%H:%M:%SZ'],
    ['printenv', 'HOME'],
    ['launchctl', 'list'],
    ['uname', '-s'],
    ['lsof', '-nP', '-iTCP', '-sTCP:LISTEN', '-Fn'],
    ['sysctl', '-n', 'hw.ncpu'],
    ['sysctl', '-n', 'vm.loadavg'],
    [
        'sysctl',
        '-n',
        'hw.memsize',
        'hw.pagesize',
        'vm.page_free_count',
        'vm.page_speculative_count',
        'vm.page_pageable_external_count',
        'vm.page_purgeable_count',
    ],
    ['ioreg', '-r', '-c', 'IOBlockStorageDriver', '-k', 'Statistics'],
    ['netstat', '-ib'],
    loggedInto('dev', 'df', '-Pk', '/'),
    loggedInto('dev', 'gh', 'api', 'user', '--jq', '.login'),
    loggedInto('dev', 'uname', '-s'),
];

// value: the reads whose last word is a folder, any of them: the size of a folder Storage measures.
const readsOfAFolder: readonly (readonly string[])[] = [['du', '-skPx']];

// value: a login into a machine that runs one command, each word quoted as the engine quotes it.
function loggedInto(machine: string, ...command: readonly string[]): readonly string[] {
    return [
        'ssh',
        '-o',
        'BatchMode=yes',
        '-o',
        'StrictHostKeyChecking=yes',
        '-o',
        'ControlMaster=no',
        '-o',
        'ConnectTimeout=5',
        machine,
        '--',
        command.map((word) => `'${word}'`).join(' '),
    ];
}

// value: a run as a recorder writes it down: the name of its program, then each word in brackets.
function recorded(argv: readonly string[]): string {
    return [argv[0] ?? '', ...argv.slice(1).map((word) => `[${word}]`)].join(' ');
}

// value: whether a recorded line is the read its words begin with, given exactly one folder more.
function ofOneFolder(line: string, read: readonly string[]): boolean {
    const begun = `${recorded(read)} [`;
    if (!line.startsWith(begun)) {
        return false;
    }
    const folder = line.slice(begun.length);
    return folder.endsWith(']') && !folder.includes('] [');
}

// value: every program a path of the engine on a Mac runs by its name, stood in for by a recorder that is the whole
// PATH: the ones of the Mac's own pages, the keychain and the sheet, the permissions, the power and the names of the
// Mac, its jobs, its tailnet, the hypervisor, and every shell or escalation a step could reach for.
const onAMac = [
    'security',
    'osascript',
    'tccutil',
    'sqlite3',
    'pmset',
    'scutil',
    'sysctl',
    'caffeinate',
    'ioreg',
    'defaults',
    'launchctl',
    'id',
    'tailscale',
    'tart',
    'df',
    'du',
    'lsof',
    'netstat',
    'stat',
    'uname',
    'open',
    'codesign',
    'git',
    'npm',
    'brew',
    'curl',
    'sh',
    'bash',
    'zsh',
    'sudo',
    'doas',
    'pkexec',
    'su',
    'kill',
    'rm',
    'mv',
    'cp',
    'mkdir',
    'chmod',
    'ln',
    'gh',
    'ps',
    'top',
    'vm_stat',
    'iostat',
    'sw_vers',
    'system_profiler',
    'diskutil',
    'networksetup',
    'softwareupdate',
    'mdfind',
    'fdesetup',
    'spctl',
    'date',
    'printenv',
    'cat',
    'echo',
    'true',
    'ls',
    'find',
    'nproc',
    'getent',
    'ss',
    'ssh',
];

// value: the folders of the system a recorder finds the real program of a read in.
const system = ['/usr/bin', '/bin', '/usr/sbin', '/sbin'];

function quoted(text: string): string {
    return `'${text.replaceAll("'", String.raw`'\''`)}'`;
}

// invariant: the stand-in of a program writes its run down, then answers each read of it what the program of the
// system answers, run by its own path, and nothing to any other run, which it never runs: no answer is typed by the
// proof, and a program the system does not hold answers as one not found.
function stoodIn(runs: string, program: string): string {
    const real = system.map((folder) => join(folder, program)).find((path) => existsSync(path));
    const answer =
        real === undefined
            ? `echo '${program}: not found' >&2; exit 127`
            : `exec ${quoted(real)} "$@"`;
    const reads = readsOnAMac
        .filter((read) => read[0] === program)
        .map((read) => `${quoted(read.slice(1).join(' '))}) ${answer} ;;`);
    const folders = readsOfAFolder
        .filter((read) => read[0] === program)
        .map((read) => `${quoted(read.slice(1).join(' '))}' '*) ${answer} ;;`);
    return [
        '#!/bin/sh',
        `line="\${0##*/}"; for word in "$@"; do line="$line [$word]"; done; printf '%s\\n' "$line" >> ${quoted(runs)}`,
        'case "$*" in',
        ...reads,
        ...folders,
        'esac',
        '',
    ].join('\n');
}

// value: the list that pins the reads of a Mac: one line for each, its words as a recorder writes them, a tab, and
// why it changes nothing.
const readsPinned = join(import.meta.dirname, 'reads-on-a-mac.txt');

// value: the looking calls of the pages a Mac draws of itself, asked of the engine as the window asks them: its
// Overview, Storage, Sign-ins, Activity, Automations, Awake, Ports and Servers, and the beat of its clock the window
// gives it, then the beat of a machine.
const lookingAtAMac = [
    '{"call":"overview.read","input":{"machine":"This Mac"}}',
    '{"call":"storage.show","input":{"machine":"This Mac"}}',
    '{"call":"accounts.list","input":{"machine":"This Mac"}}',
    '{"call":"activity.show","input":{"machine":"This Mac"}}',
    '{"call":"automations.list","input":{"machine":"This Mac","all":true}}',
    '{"call":"awake.show","input":{"machine":"This Mac"}}',
    '{"call":"ports.list","input":{"machine":"This Mac"}}',
    '{"call":"servers.list","input":{"machine":"This Mac"}}',
    '{"call":"engine.beat","input":{"machine":"This Mac"}}',
    '{"call":"engine.beat","input":{"machine":"dev"}}',
];

// value: what a line the engine answered is: an answer, or the code of the failure it was refused with.
function outcome(said: string): string {
    const [line = ''] = said.split('\n');
    if (line.startsWith('{"answer"')) {
        return 'answer';
    }
    return /"code":"(?<code>[^"]+)"/u.exec(line)?.groups?.code ?? line;
}

const macAlone = process.platform === 'darwin' ? describe : describe.skip;

describe('footprint', () => {
    // invariant: built as a Mac, the engine of this tree, open beside what others keep in the home, writes in its own
    // four folders and nowhere else, and runs only reads. With a recorder for every program a Mac path runs by its
    // name as the whole PATH, it is opened, asked every looking call of a Mac, killed with no word, opened again and
    // closed by the end of its stdin; then every line it ran, of any program, is one of the reads.
    macAlone('on a Mac', () => {
        test('testTheEngineBuiltAsAMacWritesNothingOutsideItsFolderAndRunsOnlyReads: looked at as a Mac with every program a recorder, the engine writes in its own folders alone and runs only the pinned reads', async () => {
            // Given - a seeded home, another program's socket answering, and a recorder for every program a Mac runs
            const place = placed(homed());
            seeded(place.home);
            const socket = join(place.home, '.local', 'state', 'other', 'engine.sock');
            const answering = listening(socket);
            const stand = homed();
            const runs = join(homed(), 'runs');
            for (const program of onAMac) {
                writeFileSync(join(stand, program), stoodIn(runs, program), { mode: 0o755 });
            }
            const adds = { PATH: stand };
            const before = inventory(place.home);

            // When - opened, looked at as a Mac, killed with no word, opened again, asked, and closed
            const first = opened(place.home, adds);
            const opening = await soon(async () => await answers(place.socket));
            const said = looking.map((call) => told(place.home, call, adds).exit);
            const outcomes = [];
            for (const line of lookingAtAMac) {
                outcomes.push(outcome(await asked(place.socket, line)));
            }
            await asked(place.socket, overviewOfEvery);
            process.kill(pidOf(place), 'SIGKILL');
            await first.exited;
            const second = opened(place.home, adds);
            const reopening = await soon(async () => await answers(place.socket));
            const again = told(place.home, ['status'], adds).exit;
            await second.stdin.end();
            const ended = await endedWithin(second);
            const log = join(place.state, 'logs', 'engine.log');
            const logged = existsSync(log) ? readFileSync(log, 'utf8') : '';
            const moves = moved(before, inventory(place.home));
            answering.stop();
            const ran = existsSync(runs) ? readFileSync(runs, 'utf8').split('\n') : [];
            const reads = new Set(readsOnAMac.map((read) => recorded(read)));
            const noRead = ran.filter(
                (line) =>
                    line !== '' &&
                    !reads.has(line) &&
                    !readsOfAFolder.some((read) => ofOneFolder(line, read)),
            );

            // Then - every call answered as a Mac answers it, nothing moved outside its folders, and only reads ran
            expect([
                opening,
                said,
                outcomes,
                reopening,
                again,
                ended,
                logged.includes(unfound),
                moves,
                ran.length > 1,
                noRead,
            ]).toStrictEqual([true, [0, 0, 0], [], true, 0, 0, false, [], true, []]);
        }, 60_000);
    });

    // invariant: the reads a Mac story allows grow only with their line: every read, and every read of a folder, is a
    // line of the pinned list with why it changes nothing, and every line is one of them; a run of `du` is of one
    // folder.
    test('testEveryReadOnAMacIsPinnedWithWhyItChangesNothing: each allowed read is a line of the pinned list with its why, each line is allowed, and du reads one folder', () => {
        // Given - the pinned list, and the reads the story allows
        const lines = readFileSync(readsPinned, 'utf8')
            .split('\n')
            .filter((line) => line !== '');
        const allowed = [
            ...readsOnAMac.map((read) => recorded(read)),
            ...readsOfAFolder.map((read) => `${recorded(read)} [<folder>]`),
        ];

        // When - each line is read as its words and its why, and the four lines of du are judged
        const pinned = lines.map((line) => line.split('\t'));
        const words = pinned.map(([said = '']) => said);
        const whyless = pinned.filter(([, why = '']) => why === '').map(([said = '']) => said);
        const folders = [
            'du [-skPx] [/Users/admin/.npm]',
            'du [-skPx] [/a] [/b]',
            'du [-skPx]',
            'du [-skPx] [/a] [-x]',
        ].map((line) => ofOneFolder(line, ['du', '-skPx']));

        // Then - the list is the allowed reads exactly, each with its why, and du reads one folder alone
        expect([
            whyless,
            allowed.filter((read) => !words.includes(read)),
            words.filter((read) => !allowed.includes(read)),
            folders,
        ]).toStrictEqual([[], [], [], [true, false, false, false]]);
    });

    test('testTheEngineWritesNothingOutsideItsFolder: opened beside what others keep, looked at, killed with no word and opened again, the engine writes in its own four folders alone and runs no hypervisor', async () => {
        // Given - a seeded home, another program's socket answering, and a `tart` first on the PATH that writes its runs
        const place = placed(homed());
        seeded(place.home);
        const socket = join(place.home, '.local', 'state', 'other', 'engine.sock');
        const answering = listening(socket);
        const hypervisor = join(homed(), 'tart');
        writeFileSync(hypervisor, `#!/bin/sh\necho "$@" >> '${hypervisor}-ran'\n`, { mode: 0o755 });
        const adds = { PATH: `${join(hypervisor, '..')}:/usr/bin:/bin` };
        const before = inventory(place.home);

        // When - the engine is opened, looked at, killed with no word, opened again over what it left, asked, and closed
        const first = opened(place.home, adds);
        const opening = await soon(async () => await answers(place.socket));
        const said = looking.map((call) => told(place.home, call, adds).exit);
        const overview = await asked(place.socket, overviewOfEvery);
        const pid = pidOf(place);
        process.kill(pid, 'SIGKILL');
        await first.exited;
        const second = opened(place.home, adds);
        const reopening = await soon(async () => await answers(place.socket));
        const again = told(place.home, ['status'], adds).exit;
        await second.stdin.end();
        const ended = await endedWithin(second);
        const log = join(place.state, 'logs', 'engine.log');
        const logged = existsSync(log) ? readFileSync(log, 'utf8') : '';
        const kept = [identityOf(socket) === answering.identity, await answers(socket)];
        const moves = moved(before, inventory(place.home));
        answering.stop();

        // Then - all answered, no program unfound, nothing moved outside its folders, the other socket kept, no tart
        expect([
            opening,
            said,
            overview.endsWith('\n'),
            alive(pid),
            reopening,
            again,
            ended,
            logged.includes(unfound),
            moves,
            kept,
            existsSync(place.socket),
            existsSync(`${hypervisor}-ran`),
        ]).toStrictEqual([
            true,
            [0, 0, 0],
            true,
            false,
            true,
            0,
            0,
            false,
            [],
            [true, true],
            false,
            false,
        ]);
    }, 60_000);
});
