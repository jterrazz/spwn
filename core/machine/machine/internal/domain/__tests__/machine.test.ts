import { from } from '../../../../../kernel/failure/mode.ts';
import {
    alreadyRunning,
    badName,
    noMachine,
    running,
    taken,
    thisMacName,
    twoMacs,
    unmade,
} from '../../../contract/modes.ts';
import { deletable, find, macOS, room, start } from '../machine.ts';
import type { Machine } from '../machine.ts';
import { runs } from '../made.ts';
import { free, idFor, idOf, named, unheld } from '../name.ts';

function code(thrown: () => unknown): string {
    try {
        thrown();
        return '';
    } catch (error) {
        return from(error).mode.code;
    }
}

function restingOf(thrown: () => unknown): string | undefined {
    try {
        thrown();
        return undefined;
    } catch (error) {
        return from(error).mode.resting;
    }
}

function said(thrown: () => unknown): string {
    try {
        thrown();
        return '';
    } catch (error) {
        return from(error).error();
    }
}

// value: the words with that character between two halves, so no invisible character is written in this file.
function hiding(point: number, before: string, after: string): string {
    return `${before}${String.fromCodePoint(point)}${after}`;
}

// value: Été as typed composed, and as typed with each accent apart from its letter.
const ete = 'Été';
const eteApart = ete.normalize('NFD');

describe('machine', () => {
    test('testARunningMachineCannotBeStarted', () => {
        // Given - a machine that is stopped
        const stopped: Machine = { id: 'dev', name: 'Dev', state: 'stopped' };

        // When - it is started, then started again
        const started = start(stopped);

        // Then - the first start runs it, the second is refused
        expect(started.state).toBe('running');
        expect(code(() => start(started))).toBe(alreadyRunning.code);
    });

    test('a machine not made yet is not started: it is said unmade, with the command that makes it', () => {
        // Given - a machine recorded that no guest answers for
        const half: Machine = { id: 'dev', name: 'Dev', state: 'not-made' };

        // When - it is started
        const refused = code(() => start(half));

        // Then - it is refused as a command of it is, and its repair names the make
        expect(refused).toBe('machine.unmade');
        expect(unmade.repair).toMatch(/`spwn(?:-next)? machines create <machine>`$/u);
    });

    test("a machine's name is the owner's words, NFC, its spaces tidied, 1 to 64 code points with nothing invisible", () => {
        // Given - names a machine may take, and names it may not
        const names: [string, string][] = [
            ['Test', 'Test'],
            ['Dev Linux', 'Dev Linux'],
            ['Été à Paris', 'Été à Paris'],
            [eteApart, ete],
            ['build-2', 'build-2'],
            ['  Dev   Linux  ', 'Dev Linux'],
            ['x'.repeat(64), 'x'.repeat(64)],
            ['😀'.repeat(64), '😀'.repeat(64)],
            ['é'.normalize('NFD').repeat(64), 'é'.repeat(64)],
            ['', badName.code],
            ['   ', badName.code],
            ['x'.repeat(65), badName.code],
            ['Dev\nLinux', badName.code],
            ['Dev\u0000', badName.code],
            [hiding(0x20_28, 'Dev', 'Linux'), badName.code],
            [hiding(0x20_2e, 'Dev', 'xunil'), badName.code],
            [hiding(0x20_66, 'Dev', 'Linux'), badName.code],
            [hiding(0x20_0b, 'Dev', 'Linux'), badName.code],
            [hiding(0xfe_ff, '', 'Dev'), badName.code],
            [hiding(0xad, 'De', 'v'), badName.code],
            [hiding(0x20_0d, 'De', 'v'), badName.code],
            [hiding(0x20_60, 'De', 'v'), badName.code],
        ];

        // When - each is read as a name
        const read = names.map(([raw]): [string, string] => {
            try {
                return [raw, named(raw)];
            } catch (error) {
                return [raw, from(error).mode.code];
            }
        });

        // Then - the valid ones read tidied, composed, every other is refused
        expect(read).toStrictEqual(names);
    });

    test("a machine's id is its name in lowercase letters, digits and dashes, and a clash takes the next number", () => {
        // Given - names, and the ids already held
        const held = new Set(['test', 'test-2', 'base-ubuntu']);

        // When - the id of each is derived
        const ids = [
            'Test',
            'Dev Linux',
            'Été à Paris',
            '  --Build__2--  ',
            '日本',
            'x'.repeat(64),
            'Base Ubuntu',
        ].map((name) => free(idOf(name), (id) => held.has(id)));

        // Then - each is the slug of its name, made unique by the first number free
        expect(ids).toStrictEqual([
            'test-3',
            'dev-linux',
            'ete-a-paris',
            'build-2',
            'machine',
            'x'.repeat(56),
            'base-ubuntu-2',
        ]);
    });

    test('testAMachineIsFoundByItsName', () => {
        // Given - a fleet of two machines, each named apart from its id
        const fleet: readonly Machine[] = [
            { id: 'dev', name: 'Dev Linux', state: 'stopped' },
            { id: 'lab', name: ete, state: 'stopped' },
        ];

        // When - machines are looked for by id and by name, each in any case, spacing or composition
        const found = [
            'dev',
            'DEV',
            'Dev Linux',
            'dev linux',
            ' DEV   LINUX ',
            'lab',
            'été',
            eteApart.toUpperCase(),
        ].map((word) => find(fleet, word).id);

        // Then - each word names one machine; any other is no machine
        expect(found).toStrictEqual(['dev', 'dev', 'dev', 'dev', 'dev', 'lab', 'lab', 'lab']);
        expect(code(() => find(fleet, 'box'))).toBe(noMachine.code);
    });

    test('testAThirdMachineRunningMacOSIsNotStarted', () => {
        // Given - two machines running macOS, a third stopped, and a Linux machine
        const third: Machine = { id: 'three', name: 'Three', state: 'stopped', system: macOS };
        const linux: Machine = { id: 'box', name: 'Box', state: 'stopped', system: 'linux' };
        const fleet: Machine[] = [
            { id: 'one', name: 'One', state: 'running', system: macOS },
            { id: 'two', name: 'Two', state: 'running', system: macOS },
            third,
            linux,
        ];

        // When - the third macOS and the Linux machine ask for room, then the third as one macOS starts, then stops
        const refusal = said(() => {
            room(fleet, third);
        });
        const beside = code(() => {
            room(fleet, linux);
        });
        fleet[1] = { id: 'two', name: 'Two', state: 'stopped', system: macOS };
        const starting = said(() => {
            room(fleet, third, (id) => id === 'two');
        });
        const second = code(() => {
            room(fleet, third);
        });

        // Then - the third macOS is refused naming the two that run, and every other has room
        expect([refusal, beside, starting, second]).toStrictEqual([
            `${twoMacs.code}: Three: One and Two run`,
            '',
            `${twoMacs.code}: Three: One and Two run`,
            '',
        ]);
    });

    test('testARunningMachineIsNotDeleted', () => {
        // Given - a machine that runs and one that is stopped
        const up: Machine = { id: 'dev', name: 'dev', state: 'running' };
        const down: Machine = { id: 'dev', name: 'dev', state: 'stopped' };

        // When - each is asked whether it may be deleted
        const refused = code(() => {
            deletable(up);
        });
        const allowed = code(() => {
            deletable(down);
        });

        // Then - the running one is refused, the stopped one may go
        expect([refused, allowed]).toStrictEqual([running.code, '']);
    });

    test('every name whose slug is this-mac or thismac is the computer itself, refused in one sentence', () => {
        // Given - the name of the computer itself, written every way a person might
        const spelled = [
            'This Mac',
            'this mac',
            'THIS MAC',
            'thismac',
            ' This  Mac ',
            'This-Mac',
            'this_mac!',
            'Thîs Mäc',
        ];

        // When - each is read as the name of a machine
        const refusals = spelled.map((raw) => said(() => named(raw)));

        // Then - each is refused in its own mode, which says what This Mac is, and nothing else
        expect(refusals).toStrictEqual(spelled.map((raw) => `${thisMacName.code}: ${raw}`));
        expect(thisMacName.when).toBe(
            'This Mac is the computer itself, so no machine takes its name',
        );
        expect(badName.when).toBe(
            "a machine's name is 1 to 64 characters, with no control character and no invisible mark, and a command names one by its id: lowercase letters, digits and dashes",
        );
    });

    test("a name that folds to another machine's id or name is taken, at create and at rename", () => {
        // Given - a fleet whose names are not their ids
        const fleet: readonly Machine[] = [
            { id: 'dev', name: 'Dev Linux', state: 'stopped' },
            { id: 'lab', name: ete, state: 'stopped' },
        ];

        // When - names are judged for a new machine, then for dev renamed
        const judged = [
            ['DEV', ''],
            ['dev  linux', ''],
            [eteApart, ''],
            ['Lab', 'dev'],
            ['DEV LINUX', 'dev'],
            ['Dev Box', ''],
        ].map(([name = '', own = '']) =>
            code(() => {
                unheld(fleet, name, own);
            }),
        );

        // Then - an id or a name in any case or composition is taken; a machine keeps its own in another case
        expect(judged).toStrictEqual([taken.code, taken.code, taken.code, taken.code, '', '']);
    });

    test("a derived id never equals an image, a held id or another machine's folded name", () => {
        // Given - a fleet whose names are not their ids, and the images of this Mac
        const fleet: readonly Machine[] = [
            { id: 'box', name: 'Test', state: 'stopped' },
            { id: 'test-2', name: 'Other', state: 'stopped' },
        ];
        const images = ['base-ubuntu'];

        // When - ids are given to names whose slug is held one way or another
        const ids = ['Test!', 'Base Ubuntu', 'Dev'].map((name) => idFor(fleet, images, name));

        // Then - each skips what holds its slug, the number counting on
        expect(ids).toStrictEqual(['test-3', 'base-ubuntu-2', 'dev']);
    });

    // invariant: an extension tells the two apart by what the refusal says the machine was, never by its code.
    test.each([
        ['stopped', 'machine.not-running', 'stopped'],
        ['not-made', 'machine.unmade', 'unmade'],
    ] as const)('a machine %s runs nothing, and its refusal says what it was', (state, id, was) => {
        // Given - a machine that is there and does not run
        const machine = { id: 'dev', name: 'dev', state };

        // When - a command is asked of it
        const refusal = (): void => {
            runs(machine);
        };

        // Then - it is refused by what it is
        expect(code(refusal)).toBe(id);
        expect(restingOf(refusal)).toBe(was);
    });
});
