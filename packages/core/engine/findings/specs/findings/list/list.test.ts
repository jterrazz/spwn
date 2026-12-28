import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    checks,
    code,
    firstNeed,
    fleet,
    invoke,
    unlisted,
} from '../../../__tests__/findings/mac.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';

const context = background();

describe('list', () => {
    test('testWhatNeedsTheOwnerIsOneListRankedAndCounted', async () => {
        // Given - two checks, and three machines, one of whose checks cannot be read
        const given: Given = { checks: checks(), machines: fleet('lab', 'dev', 'idle') };

        // When - what needs the owner is listed, and the count the tree reads
        const [got, error] = await invoke(given, 'needs.list', '');
        const count = await compose(given).count(context, 'lab');

        // Then - one list, found first then unread, each machine counted, and the count the same
        expect({ count, error, got }).toStrictEqual({
            count: 1,
            error: undefined,
            got:
                '{"needs":[' +
                '{"id":"7442bed6","from":"This Mac","machine":"dev","check":"disk","tone":"warn","says":"dev is full","repair":"free some space","unread":false,"cleared":false},' +
                '{"id":"018e2d47","from":"This Mac","machine":"idle","check":"disk","tone":"warn","says":"idle is full","repair":"free some space","unread":false,"cleared":false},' +
                '{"id":"5e30f8c6","from":"This Mac","machine":"lab","check":"disk","tone":"warn","says":"this check could not be read: the machine is stopped","repair":"list what needs you again, and report the check if it stays unread","unread":true,"cleared":false}],' +
                '"counts":[{"machine":"lab","needs":1},{"machine":"dev","needs":1},{"machine":"idle","needs":1}]}',
        });
    });

    test('a list says when the engine began to read it, by its clock', async () => {
        // Given - a clock that moves on while the checks are read
        let now = Date.UTC(2026, 11, 22, 7);
        const given: Given = {
            checks: [
                {
                    name: 'slow',
                    read: async () => {
                        now += 20_000;
                        return await Promise.resolve([]);
                    },
                },
            ],
            clock: { now: () => new Date(now) },
            machines: fleet('dev'),
        };

        // When - what needs the owner is listed
        const [got] = await invoke(given, 'needs.list', '');

        // Then - the list was read at the moment the call began
        expect(got).toBe(
            '{"needs":[],"counts":[{"machine":"dev","needs":0}],"at":"2026-12-22T07:00:00.000Z"}',
        );
    });

    test('a machine stopped needs nothing of its owner: no check is read on it while it is', async () => {
        // Given - the same checks and machines, lab stopped now
        const given: Given = {
            checks: checks(),
            machines: fleet('lab', 'dev', 'idle'),
            stopped: async (_context, machine) => await Promise.resolve(machine === 'lab'),
        };

        // When - what needs the owner is listed, and the count the tree reads
        const [got, error] = await invoke(given, 'needs.list', '');
        const count = await compose(given).count(context, 'lab');

        // Then - lab is counted as needing nothing, and its check that could not be read is no need
        expect({ count, error, got }).toStrictEqual({
            count: 0,
            error: undefined,
            got:
                '{"needs":[' +
                '{"id":"7442bed6","from":"This Mac","machine":"dev","check":"disk","tone":"warn","says":"dev is full","repair":"free some space","unread":false,"cleared":false},' +
                '{"id":"018e2d47","from":"This Mac","machine":"idle","check":"disk","tone":"warn","says":"idle is full","repair":"free some space","unread":false,"cleared":false}],' +
                '"counts":[{"machine":"lab","needs":0},{"machine":"dev","needs":1},{"machine":"idle","needs":1}]}',
        });
    });

    test('testANeedKeepsItsIDWhileItSaysTheSame', async () => {
        // Given - the same check on one machine, twice, then on another

        // When - each is listed
        const first = await firstNeed({ checks: checks(), machines: fleet('dev') });
        const again = await firstNeed({ checks: checks(), machines: fleet('dev') });
        const other = await firstNeed({ checks: checks(), machines: fleet('box') });

        // Then - the same thing keeps its id of eight letters, and what changes gets another
        expect([first.id.length, first.id === again.id, first.id === other.id]).toStrictEqual([
            8,
            true,
            false,
        ]);
    });

    test('testMachinesThatAreNotListedFailTheList', async () => {
        // Given - machines that could not be listed, and no machine given

        // When - each is listed
        const [, error] = await invoke({ checks: checks(), machines: unlisted }, 'needs.list', '');
        const none = await invoke({ checks: checks() }, 'needs.list', '');

        // Then - the first fails by its declared code, and the second lists nothing
        expect(code(error)).toBe('findings.fleet-unread');
        expect(none).toStrictEqual(['{"needs":[],"counts":[]}', undefined]);
    });
});
