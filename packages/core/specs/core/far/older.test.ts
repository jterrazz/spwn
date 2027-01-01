import { settled } from '@spwn/test/double';

import type { Handler, Meta } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { fleet, machine } from '../../../machine/machine/contract/documents.ts';
import { fleet as opened, released } from '../__setup__/machines.ts';
import { pairedMac } from '../__setup__/paired.ts';

const words = wire.list(wire.text());

// value: a machine as this build says it but for its maker, then its maker, written out as both are today.
const fields = {
    id: wire.text(),
    name: wire.text(),
    state: wire.text(),
    disk: wire.sometimes(wire.integer()),
    ephemeral: wire.sometimes(wire.bool()),
    kind: wire.sometimes(wire.text()),
    system: wire.sometimes(wire.text()),
    title: wire.sometimes(wire.text()),
    note: wire.sometimes(wire.text()),
    waits: wire.sometimes(words),
};
const maker = wire.document('Maker', {
    creation: wire.text(),
    id: wire.text(),
    name: wire.text(),
    gone: wire.sometimes(wire.bool()),
});
const without = wire.document('Machine', fields);
const within = wire.document('Machine', { ...fields, maker: wire.sometimes(maker) });

// value: the calls of this build, each that answers a machine answering it as `one` says it.
function saying(one: typeof within | typeof without) {
    const answers = new Map<unknown, Meta['answers']>([
        [fleet, wire.document('Fleet', { machines: wire.list(one) })],
        [machine, one],
    ]);
    return (calls: readonly Handler[]): readonly Handler[] =>
        calls.map((handler) => {
            const meta = handler.meta();
            const other = answers.get(meta.answers);
            return other === undefined
                ? handler
                : { ...handler, meta: () => ({ ...meta, answers: other }) };
        });
}

afterEach(settled);

// invariant: two builds that say a family of calls otherwise never guess it: that family is off between them and says
// what to do, and every other family goes on.
describe('older', () => {
    afterEach(released);

    test('a paired Mac on the build before a machine said its maker reads no fleet and is told to install the same Spwn on both, while the other families answer', async () => {
        // Given - a fleet of one machine another made, and a Mac paired on the build before
        const on = await opened([
            { by: 'dev@20261130T000000Z', name: 'lab', running: false, whole: true },
        ]);

        // When - it asks the fleet, then the images
        const older = await pairedMac(on, undefined, undefined, saying(without));
        const [list, images] = [await older('machines.list', {}), await older('images.list', {})];

        // Then - the fleet is refused whole, never misread, and the images are read
        expect(list).toMatch(
            /^link\.off: studio: Machines is off between these two Macs; everything else works\. Install the same Spwn on both/u,
        );
        expect(images).toContain('images');
    });

    test('the maker alone is what sets it apart: the same Mac that says it reads the fleet', async () => {
        // Given - the same fleet, and a Mac whose machines are written out with their maker
        const on = await opened([
            { by: 'dev@20261130T000000Z', name: 'lab', running: false, whole: true },
        ]);

        // When - it asks the fleet
        const same = await pairedMac(on, undefined, undefined, saying(within));
        const list = await same('machines.list', {});

        // Then - it reads who made lab
        expect(list).toContain('"maker":{"creation":"dev@20261130T000000Z"');
    });
});
