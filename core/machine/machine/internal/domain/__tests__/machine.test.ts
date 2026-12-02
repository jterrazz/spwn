import { from } from '../../../../../kernel/failure/mode.ts';
import { alreadyRunning, noMachine, running, twoMacs } from '../../../contract/modes.ts';
import { deletable, find, macOS, named, room, start } from '../machine.ts';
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
        const stopped: Machine = { name: 'dev', state: 'stopped' };

        // When - it is started, then started again
        const started = start(stopped);

        // Then - the first start runs it, the second is refused
        expect(started.state).toBe('running');
        expect(code(() => start(started))).toBe(alreadyRunning.code);
    });

    test('testAMachineIsNamedInLowercaseLettersDigitsAndDashes', () => {
        // Given - names a machine may take, and names it may not
        const names: [string, boolean][] = [
            ['dev', true],
            ['build-2', true],
            ['', false],
            ['-dev', false],
            ['Dev', false],
            ['a b', false],
            ['../etc', false],
            ['This Mac', false],
            ['this mac', false],
            ['This Mac ', false],
        ];

        // When - each is read as a name
        const read = names.map(([raw]) => [raw, code(() => named(raw)) === '']);

        // Then - the valid ones read, every other is refused
        expect(read).toStrictEqual(names);
    });

    test('testAMachineIsFoundByItsName', () => {
        // Given - a fleet of one machine
        const fleet: readonly Machine[] = [{ name: 'dev', state: 'stopped' }];

        // When - a machine of it and a machine outside it are looked for
        const found = find(fleet, 'dev');

        // Then - the first is found, the second is no machine
        expect(found.name).toBe('dev');
        expect(code(() => find(fleet, 'lab'))).toBe(noMachine.code);
    });

    test('testAThirdMachineRunningMacOSIsNotStarted', () => {
        // Given - two machines running macOS, a third stopped, and a Linux machine
        const third: Machine = { name: 'three', state: 'stopped', system: macOS };
        const linux: Machine = { name: 'box', state: 'stopped', system: 'linux' };
        const fleet: Machine[] = [
            { name: 'one', state: 'running', system: macOS },
            { name: 'two', state: 'running', system: macOS },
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
        fleet[1] = { name: 'two', state: 'stopped', system: macOS };
        const second = code(() => {
            room(fleet, third);
        });

        // Then - the third macOS is refused naming the two that run, and every other has room
        expect([refusal, beside, second]).toStrictEqual([
            `${twoMacs.code}: three: one and two run`,
            '',
            '',
        ]);
    });

    test('testARunningMachineIsNotDeleted', () => {
        // Given - a machine that runs and one that is stopped
        const up: Machine = { name: 'dev', state: 'running' };
        const down: Machine = { name: 'dev', state: 'stopped' };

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

    test("the name This Mac is the computer itself, never a machine's, in any case or spacing", () => {
        // Given - the name of the computer itself, written every way a person might
        const spelled = ['This Mac', 'this mac', 'THIS MAC', 'thismac', ' This  Mac ', 'This\tMac'];

        // When - each is read as the name of a machine
        const refusals = spelled.map((raw) => said(() => named(raw)));

        // Then - each is refused, saying what This Mac is
        expect(refusals).toStrictEqual(
            spelled.map(
                (raw) => `machine.bad-name: ${raw}: This Mac is the computer itself, not a machine`,
            ),
        );
    });
});
