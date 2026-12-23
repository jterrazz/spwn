import { settled } from '@spwn/test/double';

import { background } from '../../../kernel/confirmation/context.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

afterEach(settled);

// value: the machines `images.list` names for macos, or nothing when it says nothing of them.
async function machinesOf(on: Fleet): Promise<string | undefined> {
    const list = on.calls.find((handler) => handler.meta().name === 'images.list');
    const answer = JSON.stringify(await list?.invoke(background(), '{}'));
    return /"name":"macos","[^}]*?"machines":(?<machines>\[[^\]]*\])/u.exec(answer)?.groups
        ?.machines;
}

describe('machines', () => {
    afterEach(released);

    test('the composed engine names the machines made from an image by their records, and says nothing of them once one record is damaged', async () => {
        // Given - the composed core over two machines made from macos and one from another image
        const guest = { running: false, whole: true };
        const on = await fleet([
            { ...guest, image: 'macos', name: 'photos' },
            { ...guest, image: 'macos', name: 'builder' },
            { ...guest, name: 'web' },
        ]);

        // When - the images are listed, then listed with the record of a machine damaged
        const named = await machinesOf(on);
        await on.shelf.put(
            background(),
            'machine.machines',
            'broken',
            new TextEncoder().encode('{"kind":"machine-record"}'),
        );
        const unread = await machinesOf(on);

        // Then - both by their names, then nothing, for the damaged one may be a third
        expect([named, unread]).toStrictEqual(['["builder","photos"]', undefined]);
    });
});
