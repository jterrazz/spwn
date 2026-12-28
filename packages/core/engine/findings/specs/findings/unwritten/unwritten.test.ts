import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { admitting } from '../../../../device/contract/presented.ts';
import {
    device,
    fleet,
    handlerOf,
    id,
    need,
    needsFrom,
    needsOf,
} from '../../../__tests__/findings/mac.ts';
import { compose } from '../../../composition.ts';

const context = background();

describe('unwritten', () => {
    test('an act whose line the journal lost is one need of this Mac, which never asks for it to be run again', async () => {
        // Given - a program that keeps no memory
        const composed = compose({ machines: fleet(thisMac) });

        // When - an act that finished loses its line twice, and one that failed loses its own
        composed.unwritten('images.remove', true);
        composed.unwritten('images.remove', true);
        composed.unwritten('machines.stop', false);
        const { needs } = await needsOf(composed.calls, '{}');

        // Then - each act is one need of this Mac, saying how it ended and to look before anything is run
        expect(needs.map((one) => [one.machine, one.says, one.repair])).toStrictEqual([
            [
                thisMac,
                'images.remove finished, 2 times, but the journal may hold no line of it',
                'do not run it again for this: look at what it changed, then clear this need',
            ],
            [
                thisMac,
                'machines.stop ended with a failure, but the journal may hold no line of it',
                'look at what it changed before you run it again, then clear this need',
            ],
        ]);
    });

    test('a cleared one is listed again when the next line is lost, and a device that asks is told none', async () => {
        // Given - one lost line, its need cleared by its owner
        const composed = compose({ machines: fleet(thisMac) });
        composed.unwritten('images.remove', true);
        const { needs } = await needsOf(composed.calls, '{}');
        const [first = need({})] = needs;
        await handlerOf(composed.calls, 'needs.clear').invoke(context, id(first));
        const cleared = await needsOf(composed.calls, '{}');

        // When - the next line is lost, and the needs are asked here and by a device
        composed.unwritten('images.remove', true);
        const again = await needsOf(composed.calls, '{}');
        const asking = admitting(context, device('studio'));
        const told = await handlerOf(composed.calls, 'needs.list').invoke(asking, '{}');
        const far = needsFrom(told);

        // Then - it left the list, came back here, and the device never saw it
        expect([cleared.needs.length, again.needs.length, far.needs.length]).toStrictEqual([
            0, 1, 0,
        ]);
    });
});
