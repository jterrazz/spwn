import { forgetRoot, rootOnThisMac } from '@spwn/core/engine/engine';
import { chmodSync, linkSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import { askpassOf } from '../../../asking.ts';
import {
    alive,
    answers,
    endedWithin,
    homed,
    opened,
    pidOf,
    placed,
    refusedIn,
    served,
    soon,
    theirs,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { identityOf, inventory, left, listening, moved } from '../__setup__/kept.ts';
import { holding } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: what the engine says when a folder it works in is not its own, and when it has no place to answer on.
function foreign(subject: string): string {
    return `a folder the engine works in is not its own: ${subject}\n  repair: move aside what stands at that place, then open Spwn again: the engine makes its own folder there\n`;
}

function unplaced(subject: string): string {
    return `the engine has no place to answer on${subject}\n  repair: set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again\n`;
}

function held(socket: string, pid: string): string {
    return `another engine answers on this socket: ${socket}${pid}\n  repair: quit the app that holds it, or wait for it to end, then open it again\n`;
}

// value: the subjects the system brick refuses a folder of the start with (`divergences.md`, "The engine's start").
function rootRefused(place: Place): string {
    return `${place.state}: refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${place.root} is a link`;
}

function doorRefused(state: string, what: string): string {
    return `${state}: refused: the door is loaded from a folder of this user's alone, and ${state} is ${what}`;
}

// value: another program's folder of state, laid beside the engine's under the root of state of the place.
function besideOf(place: Place): string {
    return theirs(join(place.root, 'other'));
}

function folder(place: Place, mode: number): void {
    mkdirSync(place.state, { mode: 0o700, recursive: true });
    chmodSync(place.state, mode);
}

// value: the root of state of the place made a link to a folder elsewhere in the home, another program's state laid in
// that folder, a `spwn-next` made inside it, the link pointing at that folder or at the state itself.
function rootLinked(place: Place, intoTheirs: boolean): void {
    const elsewhere = join(place.home, 'elsewhere');
    const other = theirs(join(elsewhere, 'other'));
    mkdirSync(join(other, 'spwn-next'), { mode: 0o700 });
    mkdirSync(dirname(place.root), { mode: 0o700, recursive: true });
    symlinkSync(intoTheirs ? other : elsewhere, place.root);
}

// value: the cases whose folder of state is the engine's own, so the start loads its door before the lock refuses it,
// and leaves the folder its door is loaded from (`divergences.md`, "The files left").
const doorLeft: ReadonlySet<string> = new Set([
    'its lock, a link to another program lock',
    'its lock, a hard link to another program lock',
]);

// value: each folder of another's at a place of the engine, laid, with the subject its refusal names.
const anothers: readonly (readonly [string, (place: Place) => string])[] = [
    [
        'the folder of its state, a link to another program state',
        (place) => {
            symlinkSync(besideOf(place), place.state);
            return doorRefused(place.state, 'a link');
        },
    ],
    [
        'the folder of its state, a file',
        (place) => {
            besideOf(place);
            writeFileSync(place.state, 'mine\n', { mode: 0o600 });
            return doorRefused(place.state, 'no folder');
        },
    ],
    [
        'the root of state, a link beside another program state',
        (place) => {
            rootLinked(place, false);
            return rootRefused(place);
        },
    ],
    [
        'the root of state, a link into another program state',
        (place) => {
            rootLinked(place, true);
            return rootRefused(place);
        },
    ],
    [
        'its lock, a link to another program lock',
        (place) => {
            const other = besideOf(place);
            folder(place, 0o700);
            symlinkSync(join(other, 'engine.lock'), place.lock);
            return `${place.state}: refused: ${place.lock} is a link`;
        },
    ],
    [
        'its lock, a hard link to another program lock',
        (place) => {
            const other = besideOf(place);
            folder(place, 0o700);
            linkSync(join(other, 'engine.lock'), place.lock);
            return `${place.state}: refused: ${place.lock} is not a lock of its own`;
        },
    ],
    [
        'the folder of its state, open to others at 0755',
        (place) => {
            besideOf(place);
            folder(place, 0o755);
            return doorRefused(place.state, 'open to others, mode 0755');
        },
    ],
    [
        'the folder of its state, open to its group at 0710',
        (place) => {
            besideOf(place);
            folder(place, 0o710);
            return doorRefused(place.state, 'open to others, mode 0710');
        },
    ],
    [
        'the folder of its machines, a link to a folder of machines elsewhere',
        (place) => {
            const elsewhere = join(place.home, 'machines');
            mkdirSync(join(elsewhere, 'dev'), { mode: 0o700, recursive: true });
            mkdirSync(place.data, { mode: 0o700, recursive: true });
            symlinkSync(elsewhere, place.machines);
            return `${place.data}: vms is a link, or no folder`;
        },
    ],
    [
        'the folder of its data, a link to a folder elsewhere',
        (place) => {
            const elsewhere = join(place.home, 'data');
            mkdirSync(join(elsewhere, 'vms'), { mode: 0o700, recursive: true });
            mkdirSync(dirname(place.data), { mode: 0o700, recursive: true });
            symlinkSync(elsewhere, place.data);
            return `${place.data}: refused: the engine works in a folder of its user's alone, at mode 0700, and ${place.data} is a link, or no folder`;
        },
    ],
    [
        'the folder of its machines, open to others at 0755',
        (place) => {
            mkdirSync(place.machines, { mode: 0o700, recursive: true });
            chmodSync(place.machines, 0o755);
            return `${place.data}: vms is not yours alone with mode 0700`;
        },
    ],
];

describe('stories', () => {
    test('testTheEngineEndsWithItsStdin: the end of its stdin ends the engine cleanly within two seconds, its socket removed and its lock free', async () => {
        // Given - the engine opened in a home, its stdin held, answering, and the pid it wrote in its lock
        const place = placed();
        const engine = opened(place.home);
        const answering = await served(place.home);
        const pid = pidOf(place);

        // When - its stdin is closed while the proof, its parent, lives on
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        const gone = await soon(() => !alive(pid) && identityOf(place.socket) === '');

        // Then - it ended well within two seconds, gone with its socket, and a second engine takes its place at once
        const again = opened(place.home);
        const reopened = await served(place.home);
        await again.stdin.end();
        expect([answering, pid, ended, gone, reopened, await endedWithin(again)]).toStrictEqual([
            true,
            engine.pid,
            0,
            true,
            true,
            0,
        ]);
    }, 30_000);

    test('testASecondEngineIsRefusedTheSocket: a second engine on the same place is refused, naming the pid that holds the socket, before any effect', async () => {
        // Given - an engine answering in a home, and its socket's file
        const place = placed();
        const first = opened(place.home);
        await soon(async () => await holding(place, first));
        const before = identityOf(place.socket);

        // When - a second engine is started on the same place
        const second = refusedIn(place.home);

        // Then - it is refused as held, the first one's pid named, and the first keeps its socket and answers
        const kept = [identityOf(place.socket) === before, await answers(place.socket)];
        await first.stdin.end();
        expect([second, kept, await endedWithin(first)]).toStrictEqual([
            { exit: 2, stderr: held(place.socket, `: pid ${String(first.pid)}`), stdout: '' },
            [true, true],
            0,
        ]);
    }, 30_000);

    test("testASocketThatAnswersIsNeverTaken: a socket another program answers on at the engine's place refuses the engine, which moves nothing", async () => {
        // Given - another program's state beside the engine's, and a socket another program answers on at its place
        const place = placed();
        besideOf(place);
        const answering = listening(place.socket);
        const before = inventory(place.home);

        // When - the engine is started there
        const run = refusedIn(place.home);

        // Then - refused as held by no pid, the socket the same file still answering, and nothing moved in the home
        const kept = [identityOf(place.socket) === answering.identity, await answers(place.socket)];
        const moves = left(place, before);
        answering.stop();
        expect([run, kept, moves]).toStrictEqual([
            { exit: 2, stderr: held(place.socket, ''), stdout: '' },
            [true, true],
            [],
        ]);
    });

    test.each([
        [
            'a file',
            (socket: string) => {
                writeFileSync(socket, 'mine\n', { mode: 0o600 });
            },
        ],
        [
            'a folder',
            (socket: string) => {
                mkdirSync(socket, { mode: 0o700 });
                writeFileSync(join(socket, 'mine'), 'mine\n', { mode: 0o600 });
            },
        ],
    ] as const)(
        "testWhatIsNoSocketIsLeft: %s at the socket's place refuses the engine, which leaves it as it was",
        (_case, lay) => {
            // Given - another program's state beside the engine's, and what is no socket at the socket's place
            const place = placed();
            besideOf(place);
            mkdirSync(place.state, { mode: 0o700, recursive: true });
            lay(place.socket);
            const before = inventory(place.home);

            // When - the engine is started there
            const run = refusedIn(place.home);

            // Then - it has no place to answer on, said with the socket, and nothing moved in the home
            expect([run, left(place, before)]).toStrictEqual([
                { exit: 1, stderr: unplaced(`: ${place.socket}: not a socket`), stdout: '' },
                [],
            ]);
        },
    );

    test.each(anothers)(
        'testAFolderOfAnothers: %s refuses the engine before any effect, every path of the home as it was but, behind a lock of another, the folder its door is loaded from',
        (name, lay) => {
            // Given - a home where a folder of the engine's is another's
            const place = placed();
            const subject = lay(place);
            const before = inventory(place.home);

            // When - the engine is started there
            const run = refusedIn(place.home);

            // Then - refused as foreign, the folder named, and the home unchanged but, for a lock, its door's folder
            const door = relative(place.home, join(place.state, 'door'));
            expect([
                run,
                moved(before, inventory(place.home), (path) => doorLeft.has(name) && path === door),
            ]).toStrictEqual([{ exit: 2, stderr: foreign(subject), stdout: '' }, []]);
        },
    );

    test('testNoPlaceComesFromOutside: a variable that once named its socket, and the root of state the system may name, are ignored', async () => {
        // Given - another program's state, and two variables that lead into it
        const place = placed();
        const other = besideOf(place);
        const before = inventory(other);
        const engine = opened(place.home, {
            SPWN_ENGINE_SOCKET: join(other, 'spwn-next', 'engine.sock'),
            XDG_STATE_HOME: other,
        });

        // When - the engine opens
        const answering = await soon(async () => await holding(place, engine));
        const pid = pidOf(place);
        await engine.stdin.end();

        // Then - it answered at its place under the home, held by its own pid, and wrote nothing where the variables lead
        expect([
            answering,
            pid,
            await endedWithin(engine),
            moved(before, inventory(other), () => false),
        ]).toStrictEqual([true, engine.pid, 0, []]);
    });

    test('testAnUncleanHomeIsRefused: a home that is not written clean gives the engine no place, before any effect', () => {
        // Given - a home holding a folder, named through it and back
        const place = placed();
        besideOf(place);
        mkdirSync(join(place.home, 'away'), { mode: 0o700 });
        const before = inventory(place.home);

        // When - the engine is started with that home
        const run = refusedIn(`${join(place.home, 'away')}/..`);

        // Then - it has no place, and the home is unchanged to the byte
        expect([run, moved(before, inventory(place.home), () => false)]).toStrictEqual([
            { exit: 1, stderr: unplaced(''), stdout: '' },
            [],
        ]);
    });

    test('testAHomeTooLongForTheSocketIsRefused: a home that puts the socket at 104 bytes refuses the engine before it makes anything, one byte shorter opens it', () => {
        // Given - two homes whose socket's path is 104 bytes, then 103
        const under = homed();
        const tail = '/.local/state/spwn-next/engine.sock'.length;
        const runs = [104, 103].map((bytes) => {
            const home = join(under, 'h'.repeat(bytes - tail - under.length - 1));
            mkdirSync(home, { mode: 0o700 });
            const socket = join(home, '.local', 'state', 'spwn-next', 'engine.sock');
            const before = inventory(home);
            const run = refusedIn(home);
            return [
                socket.length,
                run.exit,
                run.stderr,
                bytes === 104 ? moved(before, inventory(home), () => false) : [],
            ];
        });
        const socket = join(
            under,
            'h'.repeat(104 - tail - under.length - 1),
            '.local',
            'state',
            'spwn-next',
            'engine.sock',
        );

        // Then - the first is unplaced, said with the socket and its bytes, nothing made; the second opens and ends well
        expect(runs).toStrictEqual([
            [104, 1, unplaced(`: ${socket}: 104 bytes, and a socket's path holds fewer`), []],
            [103, 0, '', []],
        ]);
    });

    test('testTheEngineRunsNoSudoWhileNoPlanRunsOnThisMac: an engine run from no app names no program that asks the owner, so no plan of an admin step runs on This Mac and it hands its start nothing to give back', () => {
        // Given - the program an engine run from the sources, from no app, names to ask the owner through
        const askpass = askpassOf({ mac: true, resolved: process.execPath });
        const handed = [askpass, rootOnThisMac(askpass), forgetRoot(askpass) === undefined];

        // Then - none, no plan runs one, and no right to give back is handed
        expect(handed).toStrictEqual(['', false, true]);
    });
});
