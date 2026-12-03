import { chmodSync, linkSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
    cleaned,
    elsewhere,
    foreign,
    homed,
    inventory,
    moved,
    placed,
    refusedIn,
    unplaced,
} from '../__setup__/program.ts';
import type { Place } from '../__setup__/program.ts';

afterAll(cleaned);

// value: the system's refusal of a folder of state the door cannot be loaded from (divergences, "The engine's start").
const unloaded = (p: Place, what: string): string =>
    `${p.state}: refused: the door is loaded from a folder of this user's alone, and ${p.state} is ${what}`;

// value: the system's refusal of a root of state that is a link (divergences, "The engine's start").
const linked = (p: Place): string =>
    `${p.state}: refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${p.root} is a link`;

// value: the cases whose folder of state is the engine's own, where its empty door folder is left (divergences).
const lockOfItsOwn: ReadonlySet<string> = new Set(['hard', 'lock']);

function stateAt(p: Place, mode: number): void {
    mkdirSync(p.state, { mode: 0o700, recursive: true });
    chmodSync(p.state, mode);
}

function rootTo(p: Place, to: string): void {
    mkdirSync(dirname(p.root), { mode: 0o700, recursive: true });
    symlinkSync(dirname(to), p.root);
}

function lockOf(p: Place): string {
    const theirs = join(elsewhere(p.home), 'engine.lock');
    writeFileSync(theirs, '', { mode: 0o600 });
    stateAt(p, 0o700);
    return theirs;
}

const cases: readonly (readonly [string, string, (p: Place) => string])[] = [
    [
        'state',
        'the folder of its state, a link to a folder elsewhere',
        (p) => {
            mkdirSync(p.root, { mode: 0o700, recursive: true });
            symlinkSync(elsewhere(p.home, 'state'), p.state);
            return unloaded(p, 'a link');
        },
    ],
    [
        'file',
        'the folder of its state, a file',
        (p) => {
            mkdirSync(p.root, { mode: 0o700, recursive: true });
            writeFileSync(p.state, 'mine\n', { mode: 0o600 });
            return unloaded(p, 'no folder');
        },
    ],
    [
        'beside',
        'the root of state, a link to a folder elsewhere, a spwn-next made inside it',
        (p) => {
            rootTo(p, elsewhere(p.home, 'spwn-next'));
            return linked(p);
        },
    ],
    [
        'into',
        'the root of state, a link to a folder elsewhere that holds a spwn-next',
        (p) => {
            rootTo(p, elsewhere(p.home, 'theirs', 'spwn-next'));
            return linked(p);
        },
    ],
    [
        'lock',
        'its lock, a link to a file elsewhere',
        (p) => {
            symlinkSync(lockOf(p), p.lock);
            return `${p.state}: refused: ${p.lock} is a link`;
        },
    ],
    [
        'hard',
        'its lock, a hard link to a file elsewhere',
        (p) => {
            linkSync(lockOf(p), p.lock);
            return `${p.state}: refused: ${p.lock} is not a lock of its own`;
        },
    ],
    [
        'open',
        'the folder of its state, open to others at 0755',
        (p) => {
            stateAt(p, 0o755);
            return unloaded(p, 'open to others, mode 0755');
        },
    ],
    [
        'group',
        'the folder of its state, open to its group at 0710',
        (p) => {
            stateAt(p, 0o710);
            return unloaded(p, 'open to others, mode 0710');
        },
    ],
    [
        'machines',
        'the folder of its machines, a link to a folder of machines elsewhere',
        (p) => {
            const theirs = join(p.home, 'machines');
            mkdirSync(join(theirs, 'dev'), { mode: 0o700, recursive: true });
            mkdirSync(p.data, { mode: 0o700, recursive: true });
            symlinkSync(theirs, p.machines);
            return `${p.data}: vms is a link, or no folder`;
        },
    ],
    [
        'data',
        'the folder of its data, a link to a folder elsewhere',
        (p) => {
            const theirs = join(p.home, 'data');
            mkdirSync(join(theirs, 'vms'), { mode: 0o700, recursive: true });
            mkdirSync(dirname(p.data), { mode: 0o700, recursive: true });
            symlinkSync(theirs, p.data);
            return `${p.data}: refused: the engine works in a folder of its user's alone, at mode 0700, and ${p.data} is a link, or no folder`;
        },
    ],
    [
        'shared',
        'the folder of its machines, open to others at 0755',
        (p) => {
            mkdirSync(p.machines, { mode: 0o700, recursive: true });
            chmodSync(p.machines, 0o755);
            return `${p.data}: vms is not yours alone with mode 0700`;
        },
    ],
];

describe('folders', () => {
    test.each(cases)(
        'testAFolderOfAnothers: %s, %s, refuses the engine before any effect, every path of the home left as it was',
        (name, _does, lay) => {
            // Given - a home where that stands at the engine's place
            const p = placed();
            const subject = lay(p);
            const before = inventory(p.home);
            const run = refusedIn(p.home);
            const left = moved(
                before,
                inventory(p.home),
                (path) => lockOfItsOwn.has(name) && path === '.local/state/spwn-next/door',
            );

            // Then - refused as foreign, naming it, and the home the same to the byte
            expect([run, left]).toStrictEqual([
                { exit: 2, stderr: foreign(subject), stdout: '' },
                [],
            ]);
        },
    );

    test('testAnUncleanHomeIsRefused: a home that is not written clean gives the engine no place, refused before any effect', () => {
        // Given - a home named through a folder and its `..`
        const p = placed();
        mkdirSync(join(p.home, 'away'), { mode: 0o700 });
        const before = inventory(p.home);
        const run = refusedIn(`${join(p.home, 'away')}/..`);

        // Then - unplaced, and the home the same to the byte
        expect([run, moved(before, inventory(p.home))]).toStrictEqual([
            { exit: 1, stderr: unplaced(''), stdout: '' },
            [],
        ]);
    });

    test('testAHomeTooLongForTheSocketIsRefused: a home that puts the socket at 104 bytes refuses the engine before it makes anything, and one byte shorter opens it', () => {
        // Given - two homes under one folder, whose sockets would be 104 and 103 bytes long
        const under = homed();
        const tail = '/.local/state/spwn-next/engine.sock'.length;
        const [long, short] = [104, 103].map((bytes) => {
            const home = join(under, 'h'.repeat(bytes - tail - under.length - 1));
            mkdirSync(home, { mode: 0o700 });
            return home;
        });
        if (long === undefined || short === undefined) {
            throw new Error('two homes were made');
        }
        const socket = join(long, '.local', 'state', 'spwn-next', 'engine.sock');
        const before = inventory(long);
        const refused = refusedIn(long);
        const left = moved(before, inventory(long));
        const opens = refusedIn(short);

        // Then - the long one unplaced by the bytes of its socket and left as it was, the short one opened and ended well
        expect([socket.length, refused, left, [opens.exit, opens.stderr]]).toStrictEqual([
            104,
            {
                exit: 1,
                stderr: unplaced(`: ${socket}: 104 bytes, and a socket's path holds fewer`),
                stdout: '',
            },
            [],
            [0, ''],
        ]);
    });
});
