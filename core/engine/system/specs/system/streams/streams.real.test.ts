import { real } from '@spwn/test/cell';
import { join } from 'node:path';

import { context, install, Places, realSystem } from '../../__setup__/installed.ts';

real.describe('streams', { on: ['linux', 'macos'] }, (box) => {
    const places = new Places(box.folder);

    afterEach(() => {
        places.end();
    });

    test('a program that writes to /dev/stderr by name is refused on Linux, whose stream of errors is a socket, and heard on macOS', async () => {
        // Given - a program that opens /dev/stderr by its name, then says how that went on its output
        const place = places.place();
        install(
            join(place, 'names'),
            '#!/bin/sh\nif echo x > /dev/stderr; then printf opened; else printf refused; fi\n',
        );

        // When - it is run
        const ran = await realSystem().programs.run(context, { program: join(place, 'names') });

        // Then - on Linux the name leads to a socket no file can open; on macOS it is the stream itself
        expect([ran.output, ran.errors.includes('x\n')]).toStrictEqual(
            process.platform === 'linux' ? ['refused', false] : ['opened', true],
        );
    });
});
