import { settled } from '@spwn/test/double';

import { given, named } from '../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import { debian } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import { pairedMac } from '../__setup__/paired.ts';

const refused =
    "system.root-refused: mini-mac: root is asked only on This Mac's own engine, never by a paired device";

afterEach(settled);

describe('lockdown', () => {
    afterEach(released);

    test('amendment 101 on the composed path: a paired Mac that starts a machine whose image declares a lockdown is answered system.root-refused before any step, nothing runs as root, and the machine stays stopped', async () => {
        // Given - the composed core over mini-mac, stopped, made from the image `macos`, and a paired Mac whose link is answered under its name
        const rooted: string[] = [];
        const on = await fleet([{ image: 'macos', name: 'mini-mac', running: false }], {
            guests: debian(rooted),
        });
        const far = await pairedMac(on, (context: Context) => named(given(context), 'mini-mac'));

        // When - the paired Mac starts it
        const started = await far('machines.start', { name: 'mini-mac' });
        const [, listed] = await on.run('machines', 'list');

        // Then - refused by the machine brick before any step: nothing run as root, the machine still stopped
        expect(started).toContain(refused);
        expect([
            rooted,
            listed.includes('{"id":"mini-mac","name":"mini-mac","state":"stopped"'),
        ]).toStrictEqual([[], true]);
    });
});
