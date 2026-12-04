import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import { answers, endedWithin, homed, opened, placed, soon, told, unmade } from '../__setup__/homes.ts';
import { guests, marked, ownTart } from '../life/__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: the programs found inside the machine of the story. `npm` is signed out until `npm login`, which prints a
// code; `gh` holds a sign-in that no longer works; the disk is nearly full; its four processors have eight things to
// run, and half of its memory is free; its kernel is Linux, which wrote and received a constant amount; its one
// listener is ssh, on every interface; and it has no `pmset` and no `launchctl`, as no Linux has.
const inside: Readonly<Record<string, string>> = {
    cat: [
        'case "$1" in',
        "/proc/loadavg) echo '8.00 4.00 2.00 3/200 4242' ;;",
        "/proc/meminfo) printf 'MemTotal: 8192 kB\\nMemAvailable: 4096 kB\\n' ;;",
        "/proc/diskstats) echo '   8       0 vda 1 0 1 1 1 0 2048 1 0 1 1 0 0 0 0 0 0' ;;",
        "/proc/net/dev) printf 'Inter-|\\n face |\\n  eth0: 4096 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0\\n' ;;",
        'esac',
        '',
    ].join('\n'),
    df: "echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'\necho '/dev/disk1 10485760 9728000 757760 93% /'\n",
    gh: "echo 'HTTP 401: Bad credentials (https://api.github.com/user)' >&2\nexit 1\n",
    git: 'exit 0\n',
    launchctl: "echo 'sh: launchctl: not found' >&2\nexit 127\n",
    nproc: 'echo 4\n',
    npm: [
        'signed="$(dirname "$0")/signed"',
        'case "$1" in',
        "whoami) [ -e \"$signed\" ] && echo ada@example.com || { echo 'npm error code ENEEDAUTH' >&2; exit 1; } ;;",
        'login) touch "$signed"; echo 1A2B-3C4D ;;',
        'esac',
        '',
    ].join('\n'),
    pmset: "echo 'sh: pmset: not found' >&2\nexit 127\n",
    ss: "echo 'LISTEN 0 4096 0.0.0.0:22 0.0.0.0:*'\n",
    uname: 'echo Linux\n',
};

// value: the configuration of the project the engine is opened in: a sample at every beat, and a disk nearly full under
// 8% free, as the oracle's story set them by `SPWN_ACTIVITY_EVERY` and `SPWN_STORAGE_NEARLY_FULL`.
const configured = [
    'activity:',
    '    every: 0',
    'storage:',
    '    nearly-full: 8',
    '',
].join('\n');

// value: what one beat of the clock answers, on a call no presenter draws yet: its document, as data.
const beat =
    '{"data":{"machine":"dev","jobs":["machinefile.nightly","activity.sample","awake.guard","ports.tailnet"]},"citation":null,"machine":null}\n';

// value: the line of every page that says one, as the menu bar reads it.
const lines =
    '"lines":[{"page":"activity","title":"Activity","says":"200% busy"},{"page":"awake","title":"Awake","says":"Follows its Mac"},{"page":"ports","title":"Ports","says":"Nothing shared"}]';

// value: one step of the story: what it shows, the words typed, and what the command line ends with and prints.
type Step = {
    readonly does: string;
    readonly args: readonly string[];
    readonly exit: number;
    readonly stdout: string;
    readonly stderr: string;
};

const story: readonly Step[] = [
    {
        args: ['machines', 'list'],
        does: "the fleet holds the engine's two machines, one running",
        exit: 0,
        stderr: '',
        stdout: 'dev\trunning\nlab\tstopped\n',
    },
    {
        args: ['machines', 'show', 'dev', '--json'],
        does: "the machine says its pages, the core's own first, each one blocks",
        exit: 0,
        stderr: '',
        stdout:
            '{"data":{"name":"dev","state":"running","pages":[' +
            '{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read"},' +
            '{"id":"machinefile","title":"Machinefile","icon":"checklist","order":2,"pattern":"object","call":"machinefile.plan"},' +
            '{"id":"sign-ins","title":"Sign-ins","icon":"key","order":4,"pattern":"table","call":"accounts.list"},' +
            '{"id":"activity","title":"Activity","icon":"pulse","order":1,"pattern":"dashboard","call":"activity.show"},' +
            '{"id":"awake","title":"Awake","icon":"sun","order":5,"pattern":"dashboard","call":"awake.show"},' +
            '{"id":"automations","title":"Automations","icon":"layers","order":6,"pattern":"table","call":"automations.list"},' +
            '{"id":"ports","title":"Ports","icon":"arrows","order":3,"pattern":"table","call":"ports.list"},' +
            '{"id":"storage","title":"Storage","icon":"database","order":2,"pattern":"dashboard","call":"storage.show"}]},"citation":null,"machine":null}\n',
    },
    {
        args: ['accounts', 'list', '--on', 'dev', '--json'],
        does: 'the answer its page is drawn from says gh has expired and npm is still signed out',
        exit: 0,
        stderr: '',
        stdout: '{"data":{"machine":"dev","signins":[{"provider":"gh","label":"GitHub","state":"expired","who":""},{"provider":"npm","label":"npm","state":"signed-out","who":""}]},"citation":null,"machine":"dev"}\n',
    },
    {
        args: ['engine', 'beat', 'dev'],
        does: 'the clock beats, and the job of an extension samples the machine',
        exit: 0,
        stderr: '',
        stdout: beat,
    },
    { args: ['engine', 'beat', 'dev'], does: 'it beats again', exit: 0, stderr: '', stdout: beat },
    {
        args: ['engine', 'beat', 'dev'],
        does: 'and a third time: the core has kept three samples for the extension',
        exit: 0,
        stderr: '',
        stdout: beat,
    },
    {
        args: ['overview', 'brief', '--on', 'dev'],
        does: 'the menu bar reads the line of every page that says one',
        exit: 0,
        stderr: '',
        stdout: `{"data":{"machine":"dev",${lines}},"citation":null,"machine":"dev"}\n`,
    },
    {
        args: ['overview', 'read', '--on', 'dev', '--json'],
        does: 'the overview says what the checks of every extension found, as the needs brick read and ranked them',
        exit: 0,
        stderr: '',
        stdout:
            '{"data":{"machine":"dev","needs":[' +
            '{"id":"3ce91560","check":"expired","tone":"warn","says":"the sign-in to GitHub has expired","repair":"run `accounts sign-in dev gh`","fixes":false,"unread":false},' +
            '{"id":"f0ce25c3","check":"overloaded","tone":"warn","says":"dev is overloaded: its last 3 samples keep more than 90% of its processors busy","repair":"run `activity show dev`, then stop what works too hard on it","fixes":false,"unread":false},' +
            '{"id":"2a5ca54f","check":"nearly-full","tone":"warn","says":"dev is nearly full: 740 MB free of 10240","repair":"run `storage free --on dev`","fixes":false,"unread":false}],' +
            `${lines}},"citation":null,"machine":"dev"}\n`,
    },
    {
        args: ['storage', 'show', '--on', 'ghost'],
        does: 'a call of an extension on no machine is refused in the words of the API',
        exit: 2,
        stderr: 'this host has no machine of that name: ghost\n  repair: run `machines list` to read the names\n',
        stdout: '',
    },
    {
        args: ['machines', 'delete', 'dev'],
        does: 'deleting the machine lists the loss and stops',
        exit: 2,
        stderr: 'the call destroys what is named above, and its name was not typed again to confirm it: the machine dev, its disk and everything on it\n  repair: read what is lost, then run it again with --confirm and that name\n',
        stdout: '',
    },
];

// value: what a step said, as it is compared: its words, then what the command line ended with and printed.
function said(step: Step, ran: { exit: number; stderr: string; stdout: string }): string {
    return `${step.does}: exit ${String(ran.exit)}\nstdout ${ran.stdout}\nstderr ${ran.stderr}`;
}

describe('story', () => {
    // invariant: one story crosses the core and every extension the program lists, through the command line and the
    // engine and nothing else: the engine is opened as Spwn Next opens it, its stdin held by the proof, and each command
    // asks it. The machines are the engine's own, one running and one stopped, on its own `tart`, with the programs of
    // the story inside them: its pages and its overview are read, a call on no machine is refused in the words of the API and a delete with no name typed lists the loss and stops;
    // then the stdin is closed, the engine ends cleanly, and no `tart` of its PATH ran.
    test('testOneStoryAcrossTheProgram: the fleet, the pages, the sign-ins, three beats, the brief and the overview of every extension, then a clean end', async () => {
        // Given - a marked home whose engine's own `tart` holds `dev` running and `lab` stopped, the story's programs
        // inside them, and a `tart` first on the PATH that notes any run of it
        const place = placed();
        marked(place.home);
        ownTart(place, guests(join(homed(), 'tart-runs')));
        const base = join(place.machines, 'vms', 'base');
        mkdirSync(base, { mode: 0o700, recursive: true });
        writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
        const programs = join(place.machines, 'programs');
        mkdirSync(programs, { mode: 0o700, recursive: true });
        for (const [name, script] of Object.entries(inside)) {
            writeFileSync(join(programs, name), script, { mode: 0o700 });
        }
        const bin = homed();
        const ran = join(bin, 'tart-ran');
        writeFileSync(join(bin, 'tart'), `#!/bin/sh\n: > '${ran}'\n`, { mode: 0o755 });
        const project = homed();
        writeFileSync(join(project, 'configuration.yaml'), configured, { mode: 0o600 });
        const adds = { PATH: `${bin}:/usr/bin:/bin`, SPWN_MACHINES_HYPERVISOR: 'tart' };
        const engine = opened(place.home, adds, project);
        const opening = await soon(async () => await answers(place.socket));
        const made = [];
        for (const line of [
            '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
            '{"call":"machines.create","input":{"name":"lab","image":"base"}}',
            '{"call":"machines.start","input":{"name":"dev"}}',
        ]) {
            const [first = ''] = (await asked(place.socket, line)).split('\n');
            made.push(first.startsWith('{"answer"'));
        }

        // When - the story is told, each step by the command line
        const answered = story.map((step) => said(step, told(place.home, step.args, adds)));
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each step answered as the oracle's story does, the engine ended cleanly, and no `tart` of its PATH ran
        expect([opening, made, answered, ended, existsSync(ran)]).toStrictEqual([
            true,
            [true, true, true],
            story.map((step) => said(step, step)),
            0,
            false,
        ]);
    }, 90_000);
});
