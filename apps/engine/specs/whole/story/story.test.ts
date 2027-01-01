import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    answers,
    endedWithin,
    homed,
    opened,
    placed,
    soon,
    told,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, guests, ownTart, staying, thisMacRow } from '../__setup__/life.ts';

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
        String.raw`/proc/meminfo) printf 'MemTotal: 8192 kB\nMemAvailable: 4096 kB\n' ;;`,
        "/proc/diskstats) echo '   8       0 vda 1 0 1 1 1 0 2048 1 0 1 1 0 0 0 0 0 0' ;;",
        String.raw`/proc/net/dev) printf 'Inter-|\n face |\n  eth0: 4096 1 0 0 0 0 0 0 0 0 0 0 0 0 0 0\n' ;;`,
        'esac',
        '',
    ].join('\n'),
    df: "echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'\necho '/dev/disk1 10485760 9728000 757760 93% /'\n",
    gh: "echo 'HTTP 401: Bad credentials (https://api.github.com/user)' >&2\nexit 1\n",
    git: 'exit 0\n',
    launchctl: "echo 'sh: launchctl: not found' >&2\nexit 127\n",
    nproc: 'echo 4\n',
    // value: the shell of the guest finds the programs of the proof alone, and runs the script of a sample alone.
    sh: `case "$2" in *'== %s'*) PATH="\${0%/*}" exec /bin/sh "$@" ;; esac\necho 'sh: command not found' >&2\nexit 127\n`,
    npm: [
        'signed="$(dirname "$0")/signed"',
        'case "$1" in',
        'whoami) [ -e "$signed" ] && echo ada@example.com || { echo \'npm error code ENEEDAUTH\' >&2; exit 1; } ;;',
        'login) touch "$signed"; echo 1A2B-3C4D ;;',
        'esac',
        '',
    ].join('\n'),
    pmset: "echo 'sh: pmset: not found' >&2\nexit 127\n",
    ss: "echo 'LISTEN 0 4096 0.0.0.0:22 0.0.0.0:*'\n",
    // value: a start on a Mac puts this Mac's device key in the guest as root, which it takes with nothing said.
    sudo: 'exit 0\n',
    uname: 'echo Linux\n',
};

// value: the configuration of the project the engine is opened in: a sample at every beat, and a disk nearly full under
// 8% free.
const configured = ['activity:', '    every: 0', 'storage:', '    nearly-full: 8', ''].join('\n');

// value: what one beat of the clock answers, on a call no presenter of its own draws: its document key by key.
const beat = 'machine\tdev\njobs\nmachinefile.upkeep\nactivity.sample\nports.tailnet\n';

// value: the line of every page that says one, as the menu bar reads it.
const lines =
    'lines\nactivity\tActivity\tfully busy, with 2 times the work its processors can do\nawake\tAwake\tFollows its Mac\nports\tPorts\tNothing shared\n';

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
        stdout: `${thisMacRow}dev\trunning\nlab\tstopped\n`,
    },
    {
        args: ['machines', 'show', 'dev', '--json'],
        does: "the machine says its pages, the core's own first, each one blocks",
        exit: 0,
        stderr: '',
        stdout:
            '{"data":{"id":"dev","name":"dev","state":"running","door":"this build of Spwn has no program for it","seen":"<mark>","proof":"proved","pages":[' +
            '{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read"},' +
            '{"id":"machinefile","title":"Machinefile","icon":"checklist","order":2,"pattern":"object","call":"machinefile.plan"},' +
            '{"id":"plugins","title":"Plugins","icon":"plug","order":3,"pattern":"table","call":"plugins.list"},' +
            '{"id":"sign-ins","title":"Accounts","icon":"key","order":4,"pattern":"table","call":"accounts.list"},' +
            '{"id":"activity","title":"Activity","icon":"pulse","order":1,"pattern":"dashboard","call":"activity.show"},' +
            '{"id":"awake","title":"Awake","icon":"sun","order":5,"pattern":"dashboard","call":"awake.show"},' +
            '{"id":"automations","title":"Automations","icon":"layers","order":6,"pattern":"table","call":"automations.list"},' +
            '{"id":"ports","title":"Ports","icon":"arrows","order":3,"pattern":"table","call":"ports.list"},' +
            '{"id":"servers","title":"Servers","icon":"server","order":8,"pattern":"table","call":"servers.list"},' +
            '{"id":"storage","title":"Storage","icon":"database","order":2,"pattern":"dashboard","call":"storage.show"}]},"citation":null,"machine":null}\n',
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
        stdout: `machine\tdev\n${lines}`,
    },
    {
        args: ['storage', 'show', '--on', 'ghost'],
        does: 'a call of an extension on no machine is refused in the words of the API',
        exit: 2,
        stderr: 'this host has no machine of that name: ghost\n  repair: run `spwn-next machines list` to read the names\n',
        stdout: '',
    },
    {
        args: ['machines', 'delete', 'dev'],
        does: 'deleting the machine lists the loss and stops',
        exit: 2,
        stderr: 'nothing ran: the call waits for its name typed again after --confirm, to do what follows: the machine dev, its disk and everything on it\n  repair: read what it does, then run it again with --confirm and that name\n',
        stdout: '',
    },
];

// value: the mark of a machine as it is shown, which holds the moment it was made.
const mark = /"seen":"[0-9a-f]{16}"/u;

// value: what a step said, as it is compared: its words, then what the command line ended with and printed, the mark of
// a machine by its place alone.
function said(step: Step, ran: { exit: number; stderr: string; stdout: string }): string {
    const printed = ran.stdout.replace(mark, '"seen":"<mark>"');
    return `${step.does}: exit ${String(ran.exit)}\nstdout ${printed}\nstderr ${ran.stderr}`;
}

// value: the place of a story: the engine's own `tart`, its source changed as asked, the base image of its machines, and
// the programs found inside them.
function grounded(tart: (source: string) => string): Place {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    ownTart(place, tart(guests(runs)));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const programs = join(place.machines, 'programs');
    mkdirSync(programs, { mode: 0o700, recursive: true });
    for (const [name, script] of Object.entries(inside)) {
        writeFileSync(join(programs, name), script, { mode: 0o700 });
    }
    return place;
}

const activity = '{"call":"activity.show","input":{"machine":"dev","span":"1h"}}';

// value: what an engine opened again on that place says of `dev`: its activity, asked first, then its state; and how
// the engine ended.
async function reopened(place: Place, adds: Record<string, string>, project: string) {
    const engine = opened(place.home, adds, project);
    const ready = await soon(async () => await answers(place.socket));
    const after = await call(place, activity);
    const listed = await call(place, '{"call":"machines.list","input":{}}');
    await engine.stdin.end();
    const closed = await endedWithin(engine);
    const state = /"name":"dev","state":"(?<state>[a-z]+)"/u.exec(listed)?.groups?.state;
    return { after, closed, ready, state };
}

// value: the points an activity holds, as it wrote them.
function points(answer: string): string | undefined {
    return /"samples":\[.*?\]/u.exec(answer)?.[0];
}

describe('story', () => {
    // invariant: one story crosses the core and every extension the program lists, through the command line and the
    // engine and nothing else: the engine is opened as Spwn Next opens it, its stdin held by the proof, and each command
    // asks it. The machines are the engine's own, one running and one stopped, on its own `tart`, with the programs of
    // the story inside them: its pages and its brief are read, a call on no machine is refused in the words of the
    // API and a delete with no name typed lists the loss and stops; then the stdin is closed, the engine ends cleanly,
    // and no `tart` of its PATH ran.
    test('testOneStoryAcrossTheProgram: the fleet, the pages, three beats, the brief, then a clean end', async () => {
        // Given - the engine's own tart holding dev running and lab stopped with the story's programs, a tart on PATH
        const place = grounded((source) => source);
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
            const reply = await call(place, line);
            made.push(reply.startsWith('{"answer"'));
        }

        // When - the story is told, each step by the command line
        const answered = story.map((step) => said(step, told(place.home, step.args, adds)));
        const before = await call(place, activity);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // When - it is opened again, once dev, which ran as its child, ended with it
        const run = join(place.machines, 'vms', 'dev', 'running');
        const off = await soon(() => !existsSync(run));
        const again = await reopened(place, adds, project);
        const says = [before, again.after].map((answer) => [
            answer.includes('"now":200'),
            answer.includes('"stopped":true'),
        ]);

        // Then - each point survives the process, and dev, now stopped, has no figure of now
        expect(before.match(/"busy":200/gu)).toHaveLength(3);
        expect([off, again.ready, again.state, again.closed]).toStrictEqual([
            true,
            true,
            'stopped',
            0,
        ]);
        expect(points(again.after)).toBe(points(before));
        expect(says).toStrictEqual([
            [true, false],
            [false, true],
        ]);

        // Then - each step answered, the engine ended cleanly, and no `tart` of its PATH ran
        expect([opening, made, answered, ended, existsSync(ran)]).toStrictEqual([
            true,
            [true, true, true],
            story.map((step) => said(step, step)),
            0,
            false,
        ]);
    }, 90_000);

    test('the first answer of an engine opened again says a machine that stayed up as it was, never stopped', async () => {
        // Given - a dev that stays up without its engine, sampled three times
        const place = grounded(staying);
        const adds = { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };
        const project = homed();
        writeFileSync(join(project, 'configuration.yaml'), configured, { mode: 0o600 });
        const engine = opened(place.home, adds, project);
        await soon(async () => await answers(place.socket));
        await call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}');
        await call(place, '{"call":"machines.start","input":{"name":"dev"}}');
        for (const step of story.filter(({ args }) => args[1] === 'beat')) {
            told(place.home, step.args, adds);
        }
        const before = await call(place, activity);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // When - an engine is opened again, and its first call asks the activity
        const again = await reopened(place, adds, project);
        rmSync(join(place.machines, 'vms', 'dev', 'running'), { force: true });

        // Then - dev runs, and the answer is the same, its figure of now with it
        expect(before).toContain('"now":200');
        expect([ended, again]).toStrictEqual([
            0,
            { after: before, closed: 0, ready: true, state: 'running' },
        ]);
    }, 90_000);
});
