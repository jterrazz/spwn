import { settled } from '@spwn/test/double';

import type { Handler } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { fleet, machine } from '../../../machine/machine/contract/documents.ts';
import { fleet as opened, released } from '../__setup__/machines.ts';
import { pairedMac } from '../__setup__/paired.ts';

// value: a machine as a list said it before one said who made it.
const machineBefore = wire.document('Machine', {
    disk: wire.sometimes(wire.integer()),
    ephemeral: wire.sometimes(wire.bool()),
    id: wire.text(),
    kind: wire.sometimes(wire.text()),
    name: wire.text(),
    note: wire.sometimes(wire.text()),
    state: wire.text(),
    system: wire.sometimes(wire.text()),
    title: wire.sometimes(wire.text()),
});
const fleetBefore = wire.document('Fleet', { machines: wire.list(machineBefore) });

// value: the calls of this build, each that answers a machine answering it as the build before did.
function before(calls: readonly Handler[]): readonly Handler[] {
    const answers = new Map<unknown, typeof fleetBefore | typeof machineBefore>([
        [fleet, fleetBefore],
        [machine, machineBefore],
    ]);
    return calls.map((handler) => {
        const meta = handler.meta();
        const older = answers.get(meta.answers);
        return older === undefined
            ? handler
            : { ...handler, meta: () => ({ ...meta, answers: older }) };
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
        const older = await pairedMac(on, undefined, undefined, before);
        const [list, images] = [await older('machines.list', {}), await older('images.list', {})];

        // Then - the fleet is refused whole, never misread, and the images are read
        expect(list).toMatch(
            /^link\.off: studio: Machines is off between these two Macs; everything else works\. Install the same Spwn on both/u,
        );
        expect(images).toContain('images');
    });
});
