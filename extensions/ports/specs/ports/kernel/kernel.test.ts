import { background, newMachine, refusal } from '@spwn/core/engine/extensiontest';

import { ports } from '../../../extension.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { clock } from '../../../internal/infrastructure/clock/clock.ts';

describe('kernel', () => {
    test.each(['constructor', 'toString', 'FreeBSD'])(
        'a kernel no program is known for is unreadable, whatever its name: %s',
        async (kernel) => {
            // Given - a machine whose `uname -s` names a kernel no program lists the listeners of
            const box = newMachine('box', ports()).answer(`${kernel}\n`, 0, 'uname', '-s');

            // When - its ports are listed
            const said = await refusal(new Ports(clock(50)).list(background(), box, { all: '' }));

            // Then - it is unreadable, in the kernel's name
            expect(said).toBe(`ports.unreadable: box: no program lists the listeners of ${kernel}`);
        },
    );
});
