import { realKernel } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { settled } from '@spwn/test/double';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { asked } from '../../../__tests__/__setup__/ground.ts';
import { anew, composing } from '../../../shipped.ts';
import {
    looking,
    lookingAtAMac,
    ofOneFolder,
    onGuest,
    outcome,
    overviewOfEvery,
    ownOrProgramsOwn,
    readsOfAFolder,
    readsOnAMac,
    readsPinned,
    recorded,
    seeded,
} from '../__setup__/footprint.ts';
import {
    answers,
    endedWithin,
    homed,
    opened,
    pidOf,
    placed,
    soon,
    told,
    unmade,
} from '../__setup__/homes.ts';
import { inventory, listening, moved } from '../__setup__/kept.ts';

afterEach(settled);

// value: how long the engines of this file may take to go, in milliseconds: `unmade` waits two seconds for each that
// does not end and two for what they started, and a hook with no bound of its own ends at five.
const leaving = 60_000;

afterAll(async () => {
    await unmade();
}, leaving);

// value: a proof of the engine built as a Mac on the real kernel of a Mac: run on the marked macOS guest alone
// ("Machines, revised"), skipped elsewhere.
const macAlone = process.platform === 'darwin' ? onGuest : describe.skip;

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the looking calls of the pages a Mac draws of itself, typed as the command line types them, as the oracle's
// twin asked them: the status, what needs the owner, the permissions, then This Mac's Overview, Storage, Sign-ins,
// Activity, Automations, Awake, Ports and Servers, and the beat of its clock.
const lookedAtAsAMac: readonly (readonly string[])[] = [
    ['status'],
    ['needs', 'list'],
    ['permissions', 'list'],
    ...['overview read', 'storage show', 'accounts list', 'activity show', 'awake show'].map(
        (words) => [...words.split(' '), '--on', 'This Mac'],
    ),
    ['automations', 'list', '--on', 'This Mac', '--all'],
    ...['ports list', 'servers list'].map((words) => [...words.split(' '), '--on', 'This Mac']),
    ['engine', 'beat', 'This Mac'],
];

// value: whether a run, as a recorder writes it down, is a read of the pinned list: one of its reads, or a read of
// one folder.
function pinnedRead(line: string): boolean {
    return (
        readsOnAMac.some((read) => recorded(read) === line) ||
        readsOfAFolder.some((read) => ofOneFolder(line, read))
    );
}

// invariant: the recorder stands in for the one door every program of the engine is run through: it writes each run
// down as `recorded` says it, and runs nothing it was handed but a pinned read, through the real door and on a Mac
// alone; off a Mac, `uname -s` says Darwin, as the Mac this proof looks at as, so the engine reads This Mac as a Mac and a
// page that asks the system first goes on to its reads; any other run, and every other run off a Mac, ends 127 with
// nothing said, as a program no folder holds.
function recorder(real: Runner, runs: string[]): Runner {
    return {
        run: async (context, command) => {
            const line = recorded([command.program, ...(command.args ?? [])]);
            runs.push(line);
            if (process.platform !== 'darwin' && line === recorded(['uname', '-s'])) {
                return { errors: '', exit: 0, output: 'Darwin\n' };
            }
            if (process.platform !== 'darwin' || !pinnedRead(line)) {
                return { errors: '', exit: 127, output: '' };
            }
            return await real.run(context, command);
        },
    };
}

// invariant: the shipped composition of the engine built as a Mac, in a home of the proof's own, every program it runs
// handed to the recorder in place of the system's door, the world's and the grounds' alike; no keychain, device nor
// sheet of the real Mac is composed, since the world is made as off a Mac. Each looking call is told as the command
// line tells it, over a memory of its own, where the switches are read; what is answered is every run the engine made,
// in order.
async function lookedAtByARecorder(home: string): Promise<readonly string[]> {
    const project = join(home, 'project');
    mkdirSync(project, { mode: 0o700 });
    const shipping = { cwd: project, executable: '/usr/bin/true', home, kernel, mac: true };
    const made = anew({ ...shipping, mac: false });
    const runs: string[] = [];
    const programs = recorder(made.system.programs, runs);
    const core = await composing(
        shipping,
        { ...made, system: { ...made.system, programs } },
        { ...made.world, programs },
        Promise.resolve([]),
    );
    if (core instanceof FailureError) {
        throw core;
    }
    const state = join(home, '.local', 'state', 'recorded');
    const place = await made.system.opened(state, home);
    if ('refused' in place) {
        throw new Error(place.refused);
    }
    const folder = await place.local.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    const forget = await core.remember(folder, place.local.uid);
    const program = new Program({ calls: core.calls, name: 'spwn' });
    for (const words of lookedAtAsAMac) {
        await program.told(background(), words);
    }
    await forget();
    return runs;
}

describe('mac', () => {
    // invariant: built as a Mac, the engine of this tree, open beside what others keep in the home, writes in its own
    // four folders and nowhere else, and answers every page of This Mac. It is opened, asked every looking call of a
    // Mac, killed with no word, opened again and closed by the end of its stdin; This Mac answers each of its pages, and
    // `dev`, the machine of the oracle, is absent from the fleet. The engine finds every program of
    // This Mac in its fixed folders alone, by argv and never through a PATH a proof could stand in for, so what it runs
    // is held by the proof below, its door a recorder.
    macAlone('on a Mac', () => {
        test('testTheEngineBuiltAsAMacWritesNothingOutsideItsFolderAndRunsOnlyReads: looked at as a Mac, the engine writes in its own folders alone and This Mac answers every page', async () => {
            // Given - a seeded home, another program's socket answering
            const place = placed(homed());
            seeded(place.home);
            const socket = join(place.home, '.local', 'state', 'other', 'engine.sock');
            const answering = listening(socket);
            const before = inventory(place.home);

            // When - opened, looked at as a Mac, killed with no word, opened again, asked, and closed
            const first = opened(place.home);
            const opening = await soon(async () => await answers(place.socket));
            const said = looking.map((call) => told(place.home, call).exit);
            const outcomes = [];
            for (const line of lookingAtAMac) {
                outcomes.push(outcome(await asked(place.socket, line)));
            }
            await asked(place.socket, overviewOfEvery);
            process.kill(pidOf(place), 'SIGKILL');
            await first.exited;
            const second = opened(place.home);
            const reopening = await soon(async () => await answers(place.socket));
            const again = told(place.home, ['status']).exit;
            await second.stdin.end();
            const ended = await endedWithin(second);
            const moves = moved(before, inventory(place.home), ownOrProgramsOwn);
            answering.stop();

            // Then - This Mac answers its nine calls, dev is none, nothing moved outside its folders
            expect([opening, said, outcomes, reopening, again, ended, moves]).toStrictEqual([
                true,
                [0, 0, 0],
                [...Array.from({ length: 9 }, () => 'answer'), 'extension.no-machine'],
                true,
                0,
                0,
                [],
            ]);
        }, 60_000);
    });

    // invariant: looked at as a Mac, every program the engine runs through the system's door it is composed with is a
    // read of the pinned list: the shipped composition is handed a recorder in place of that door, which runs a pinned
    // read alone, and each looking call of a Mac is told; every run is then one of the reads, the pages' own among them.
    // The keychain, the devices and the sheet of the real Mac are not composed (the world is made as off a Mac), so
    // what they would run is not held here; none of them runs on a looking call.
    test('looked at as a Mac, every program the engine runs is a pinned read, and the pages of This Mac run theirs', async () => {
        // Given - a seeded home of the proof's own
        const home = homed();
        seeded(home);

        // When - the engine composed as a Mac is told every looking call, a recorder standing in for its door
        const ran = await lookedAtByARecorder(home);

        // Then - every run is a pinned read, and Storage, Sign-ins, Automations and Awake ran their programs
        const programs = new Set(ran.map((line) => line.split(' ')[0]));
        expect([
            ran.filter((line) => !pinnedRead(line)),
            ['df', 'gh', 'launchctl', 'npm', 'pmset', 'uname'].filter((one) => !programs.has(one)),
        ]).toStrictEqual([[], []]);
    }, 60_000);

    // invariant: the one named list of a program's own files excuses those paths and no other: `gh`'s device id and its
    // folder, and npm's empty `.npm` folder, are not a write, while any other file `gh` keeps beside them, anything
    // under `.npm` (npm's cache and its stamp), a path that only begins like `.npm`, and a file of the owner's are
    // each still one.
    test('the named list of a program of the owner excuses gh device id and npm empty folder alone, and any other write is still red', () => {
        // Given - a home inventoried, then written by gh's first run, by npm's first run, and by other writes
        const home = homed();
        seeded(home);
        const before = inventory(home);
        for (const [name, content] of [
            ['.local/state/gh/device-id', 'a1b2\n'],
            ['.local/state/gh/hosts.yml', 'github.com: {}\n'],
            ['.npm/_cacache/x', 'x\n'],
            ['.npm/_update-notifier-last-checked', ''],
            ['.npmrc', 'x=1\n'],
            ['.config/other/new.yaml', 'x: 1\n'],
        ] as const) {
            mkdirSync(join(home, name, '..'), { mode: 0o700, recursive: true });
            writeFileSync(join(home, name), content, { mode: 0o600 });
        }

        // When - what moved is judged with the named list
        const moves = moved(before, inventory(home), ownOrProgramsOwn);

        // Then - every write but gh's device id and its folder, and the `.npm` folder itself, is named
        expect(moves).toStrictEqual([
            '.config/other/new.yaml: written',
            '.local/state/gh/hosts.yml: written',
            '.npm/_cacache/x: written',
            '.npm/_cacache: written',
            '.npm/_update-notifier-last-checked: written',
            '.npmrc: written',
        ]);
    });

    // invariant: npm's first run leaves an empty `~/.npm` folder, and the named list excuses that folder by its whole
    // path.
    test('the named list excuses the empty npm folder of its first run', () => {
        // Given - a home inventoried, then an empty `.npm` folder made in it
        const home = homed();
        seeded(home);
        const before = inventory(home);
        mkdirSync(join(home, '.npm'), { mode: 0o700 });

        // When - what moved is judged with the named list
        const moves = moved(before, inventory(home), ownOrProgramsOwn);

        // Then - nothing is named
        expect(moves).toStrictEqual([]);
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
            '/usr/bin/env [LC_ALL=C] [/usr/bin/du] [-skPx] [/Users/admin/.npm]',
            '/usr/bin/env [LC_ALL=C] [/usr/bin/du] [-skPx] [/a] [/b]',
            '/usr/bin/env [LC_ALL=C] [/usr/bin/du] [-skPx]',
            '/usr/bin/env [LC_ALL=C] [/usr/bin/du] [-skPx] [/a] [-x]',
        ].map((line) => ofOneFolder(line, ['/usr/bin/env', 'LC_ALL=C', '/usr/bin/du', '-skPx']));

        // Then - the list is the allowed reads exactly, each with its why, and du reads one folder alone
        expect([
            whyless,
            allowed.filter((read) => !words.includes(read)),
            words.filter((read) => !allowed.includes(read)),
            folders,
        ]).toStrictEqual([[], [], [], [true, false, false, false]]);
    });
});
