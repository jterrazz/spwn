import { thisMac } from '../../../../../extension/machine.ts';
import { failed } from '../../../../../kernel/failure/failure.ts';
import { from, Mode } from '../../../../../kernel/failure/mode.ts';
import type { Fix, Need } from '../../../contract/findings.ts';
import { bad, counted, fixes, ranked, runnable, unread, warn, written } from '../rank.ts';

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
        const notRead = written(unread('lab', 'welcomed', stopped.of('lab')), '');
        const found = need({ check: 'disk', from: here, machine: 'dev', tone: warn });
        const miniWarn = need({ from: 'Mac mini', machine: 'Mac mini', tone: warn });
        const miniDevWarn = need({ from: 'Mac mini', machine: 'mini-dev', tone: warn });
        const refused = need({ check: 'permissions', from: here, machine: here, tone: bad });
        const studio = need({ from: 'Mac studio', machine: 'Mac studio', tone: warn });
        const foundLab = need({ check: 'disk', from: here, machine: 'lab', tone: warn });
        const miniDevBad = need({ from: 'Mac mini', machine: 'mini-dev', tone: bad });
        const given = [
            found,
            notRead,
            miniWarn,
            miniDevWarn,
            refused,
            studio,
            foundLab,
            miniDevBad,
        ];

        // When - they are ranked
        const got = ranked(given);

        // Then - bad first, then found, then unread; this Mac's before another's, each in the order it was given
        expect(got).toStrictEqual([
            refused,
            miniDevBad,
            found,
            foundLab,
            miniWarn,
            miniDevWarn,
            studio,
            notRead,
        ]);
        expect({
            from: notRead.from,
            says: notRead.says,
            tone: notRead.tone,
            unread: notRead.unread,
        }).toStrictEqual({
            from: here,
            says: 'this check could not be read: the machine is stopped',
            tone: warn,
            unread: true,
        });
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
            const refused = runnable(need({ ...(fix === undefined ? {} : { fix }), from: mac }));
            return refused === undefined ? '' : from(refused).mode.code;
        });

        // Then - a call no one put on the list is refused even here, and the list is the one call
        expect(got).toStrictEqual(cases.map((one) => one[2]));
        expect(fixes).toStrictEqual(['permissions.ask']);
    });
});
