import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { admitting } from '../../../../device/contract/presented.ts';
import { device, fleet, handlerOf, listed, needsFrom } from '../../../__tests__/findings/mac.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';

const given: Given = {
    machines: fleet(thisMac),
    owned: async () =>
        await Promise.resolve([
            { check: 'devices', repair: 'pair again', says: 'no paired device is let in' },
        ]),
};

describe('owned', () => {
    test('what the engine finds wrong of itself is one bad need of this Mac', async () => {
        // Given - an engine whose book lets no device in
        const { needs } = await listed(given);

        // Then - it is said once, with its way out
        expect(
            needs.map((one) => [one.check, one.machine, one.tone, one.says, one.repair]),
        ).toStrictEqual([['devices', thisMac, 'bad', 'no paired device is let in', 'pair again']]);
    });

    test('a Mac that asks over the link is told none of it', async () => {
        // Given - the same engine asked by a paired Mac
        const context = admitting(background(), device('studio', 'SHA256:studio'));

        // When - it lists the needs
        const answered = await handlerOf(compose(given).calls, 'needs.list').invoke(context, '');

        // Then - none is told
        expect(needsFrom(answered).needs).toStrictEqual([]);
    });
});
