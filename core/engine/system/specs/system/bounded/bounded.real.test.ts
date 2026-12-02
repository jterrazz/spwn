import { real } from '@spwn/test/cell';
import { join } from 'node:path';

import { context, install, Places, realSystem } from '../../__setup__/installed.ts';

const mebibyte = 1_048_576;

real.describe('bounded', { on: ['linux', 'macos'] }, (box) => {
    const places = new Places(box.folder);

    afterEach(() => {
        places.end();
    });

    test('what a program says is held near its size, never several copies of it', async () => {
        // Given - a program that says 60 MiB under a bound of 64 MiB, and the memory the engine holds before
        const place = places.place();
        install(
            join(place, 'says'),
            `#!/bin/sh\nhead -c ${String(60 * mebibyte)} /dev/zero | tr '\\0' a\n`,
        );
        Bun.gc(true);
        const before = process.memoryUsage().rss;

        // When - it is run
        const ran = await realSystem().programs.run(context, {
            most: 64 * mebibyte,
            program: join(place, 'says'),
        });
        const grown = (process.memoryUsage().rss - before) / mebibyte;

        // Then - all of it was kept, and the engine grew by less than twice what was said
        expect([ran.output.length, grown < 120]).toStrictEqual([60 * mebibyte, true]);
    }, 30_000);
});
