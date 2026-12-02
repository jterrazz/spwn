import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import { checks, code, firstNeed, fleet, invoke, unlisted } from '../__setup__/mac.ts';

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
