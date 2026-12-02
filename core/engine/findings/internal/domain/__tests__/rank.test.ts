import { thisMac } from '../../../../../extension/machine.ts';
import { failed } from '../../../../../kernel/failure/failure.ts';
import { from, Mode } from '../../../../../kernel/failure/mode.ts';
import type { Fix, Need } from '../../../contract/findings.ts';
import { bad, counted, fixes, ranked, runnable, unread, warn } from '../rank.ts';

const here = thisMac;

function need(given: Partial<Need>): Need {
    return {
        check: '',
        cleared: false,
        from: '',
        id: '',
        machine: '',
        repair: '',
        says: '',
        tone: '',
        unread: false,
        ...given,
    };
}

describe('rank', () => {
    test('testABadNeedRanksFirstThenWhatWasFoundThenWhatCouldNotBeRead', () => {
        // Given - needs of this Mac and of two other Macs, of both tones, and a check that could not be read
        const stopped = new Mode({
            code: 'disk.stopped',
            repair: 'start it',
            type: failed,
            when: 'the machine is stopped',
        });
        const notRead = unread('lab', 'welcomed', stopped.of('lab'));
        const given = [
            need({ check: 'disk', from: here, machine: 'dev', tone: warn }),
            notRead,
            need({ from: 'Mac mini', machine: 'Mac mini', tone: warn }),
            need({ from: 'Mac mini', machine: 'mini-dev', tone: warn }),
            need({ check: 'permissions', from: here, machine: here, tone: bad }),
            need({ from: 'Mac studio', machine: 'Mac studio', tone: warn }),
            need({ check: 'disk', from: here, machine: 'lab', tone: warn }),
            need({ from: 'Mac mini', machine: 'mini-dev', tone: bad }),
        ];

        // When - they are ranked
        const got = ranked(given);

        // Then - bad first, then found, then unread; this Mac's before another's, each in the order it was given
        expect(got).toStrictEqual([given[4], given[7], given[0], given[6], given[2], given[3], given[5], notRead]);
        expect([notRead.says, notRead.unread, notRead.from, notRead.tone]).toStrictEqual([
            'this check could not be read: the machine is stopped',
            true,
            here,
            warn,
        ]);
    });

    test('testEveryMachineIsCountedANeedlessOneToo', () => {
        // Given - needs this Mac read of two machines, and one another Mac reported under the same name
        const needs = [
            need({ from: here, machine: 'dev' }),
            need({ from: here, machine: 'dev' }),
            need({ from: here, machine: 'lab' }),
            need({ from: 'mini', machine: 'dev' }),
        ];

        // When - three machines are counted
        const got = counted(['dev', 'lab', 'idle'], needs);

        // Then - each is counted with what this Mac read of it, a needless one too
        expect(got).toStrictEqual([
            { machine: 'dev', needs: 2 },
            { machine: 'lab', needs: 1 },
            { machine: 'idle', needs: 0 },
        ]);
    });

    test('testACallOutsideTheClosedListIsRefusedEvenHere', () => {
        // Given - needs that carry calls on and off the closed list, read here and afar
        const cases: readonly (readonly [Fix | undefined, string, string])[] = [
            [{ arguments: {}, call: 'permissions.ask' }, here, ''],
            [{ arguments: {}, call: 'machines.delete' }, here, 'findings.by-hand'],
            [{ arguments: {}, call: 'Permissions.Ask' }, here, 'findings.by-hand'],
            [undefined, here, 'findings.by-hand'],
            [{ arguments: {}, call: 'permissions.ask' }, 'Mac mini', 'findings.far'],
            [{ arguments: {}, call: 'permissions.ask' }, '', 'findings.far'],
        ];

        // When - each is judged runnable
        const got = cases.map(([fix, mac]) => {
            const refused = runnable(need({ fix, from: mac }));
            return refused === undefined ? '' : from(refused).mode.code;
        });

        // Then - a call no one put on the list is refused even here, and the list is the one call
        expect(got).toStrictEqual(cases.map(([, , want]) => want));
        expect(fixes).toStrictEqual(['permissions.ask']);
    });
});
