import { from } from '../../../../../kernel/failure/mode.ts';
import {
    alreadyRunning,
    badName,
    noMachine,
    running,
    thisMacName,
    twoMacs,
} from '../../../contract/modes.ts';
import { deletable, find, free, idOf, macOS, named, room, start } from '../machine.ts';
import type { Machine } from '../machine.ts';

function code(thrown: () => unknown): string {
    try {
        thrown();
        return '';
    } catch (error) {
        return from(error).mode.code;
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

    test("a machine's name is the owner's words as typed, 1 to 64 characters with no control character", () => {
        // Given - names a machine may take, and names it may not
        const names: [string, string][] = [
            ['Test', 'Test'],
            ['Dev Linux', 'Dev Linux'],
            ['Été à Paris', 'Été à Paris'],
            ['build-2', 'build-2'],
            ['  Dev  ', 'Dev'],
            ['x'.repeat(64), 'x'.repeat(64)],
            ['', badName.code],
            ['   ', badName.code],
            ['x'.repeat(65), badName.code],
            ['Dev\nLinux', badName.code],
            ['Dev\u0000', badName.code],
        ];

        // When - each is read as a name
        const read = names.map(([raw]): [string, string] => {
            try {
                return [raw, named(raw)];
            } catch (error) {
                return [raw, from(error).mode.code];
            }
        });

        // Then - the valid ones read as typed, their outer spaces aside, every other is refused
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
        // Given - a fleet of two machines, the name of the second the id of the first
        const fleet: readonly Machine[] = [
            { id: 'dev', name: 'Dev Linux', state: 'stopped' },
            { id: 'lab', name: 'dev', state: 'stopped' },
        ];

        // When - machines are looked for by id, by exact name, by a name in another case, and outside it
        const found = [find(fleet, 'lab').id, find(fleet, 'Dev Linux').id, find(fleet, 'dev').id];

        // Then - the id is read first, then the exact name; any other is no machine
        expect(found).toStrictEqual(['lab', 'dev', 'dev']);
        expect(code(() => find(fleet, 'dev linux'))).toBe(noMachine.code);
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

        // When - the third macOS and the Linux machine ask for room, then the third once one macOS stopped
        const refusal = said(() => {
            room(fleet, third);
        });
        const beside = code(() => {
            room(fleet, linux);
        });
        fleet[1] = { id: 'two', name: 'Two', state: 'stopped', system: macOS };
        const second = code(() => {
            room(fleet, third);
        });

        // Then - the third macOS is refused naming the two that run, and every other has room
        expect([refusal, beside, second]).toStrictEqual([
            `${twoMacs.code}: Three: One and Two run`,
            '',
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

    test("the name This Mac is the computer itself, never a machine's, in any case or spacing, refused in one sentence", () => {
        // Given - the name of the computer itself, written every way a person might
        const spelled = ['This Mac', 'this mac', 'THIS MAC', 'thismac', ' This  Mac ', 'This\tMac'];

        // When - each is read as the name of a machine
        const refusals = spelled.map((raw) => said(() => named(raw)));

        // Then - each is refused in its own mode, which says what This Mac is, and nothing else
        expect(refusals).toStrictEqual(spelled.map((raw) => `${thisMacName.code}: ${raw}`));
        expect(thisMacName.when).toBe('This Mac is the computer itself, so no machine takes its name');
        expect(badName.when).toBe(
            "a machine's name is 1 to 64 characters, with no control character",
        );
    });
});
