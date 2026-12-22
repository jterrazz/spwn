import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf, removal, updating } from '../__setup__/bench.ts';
import { folder, inWorld } from '../__setup__/store.ts';

const context = background();

describe('store', () => {
    afterEach(settled);

    test.each([
        ['bun', 'linux'],
        ['bun', 'macos'],
        ['git', 'macos'],
        ['hyperframes-chrome', 'linux'],
        ['hyperframes-chrome', 'macos'],
        ['hyperframes-quiet', 'linux'],
        ['hyperframes-quiet', 'macos'],
        ['ohmyzsh', 'linux'],
        ['ohmyzsh', 'macos'],
        ['rustup', 'macos'],
        ['starship', 'linux'],
        ['uv', 'linux'],
    ] as const)(
        '%s on %s runs only the reviewed installer and claims no packages',
        async (plugin, os) => {
            // Given - the shipped manifest on a new guest
            const dev = inWorld(os === 'macos' ? 'bare macos' : os);
            if (os === 'macos') {
                dev.held.add('brew');
                dev.held.add('path:/bin/zsh');
                dev.held.add('path:/System/Library/Fonts');
            }
            const name = `@spwn/${plugin}`;
            const body = readFileSync(join(folder, plugin, 'scripts/install.sh'), 'utf8');
            const key = dev.part.keys?.find((one) => one.name === 'plugins');
            const plan = await key?.prepare?.(context, dev, JSON.stringify([name]), []);
            const step = plan?.steps.find((one) => one.run().at(-1) === body);

            // When - installed twice, updated and removed
            const first = await dev.command(...installing(name));
            const installed = await recordOf(dev.shelf, context, name);
            const second = await dev.command(...installing(name));
            const update = await dev.command(...updating(name));
            const removed = await dev.command(...removal(name));

            // Then - every installer warns about unknown writes and owns no file
            expect([step?.run(), step?.files(), step?.unknown()]).toStrictEqual([
                ['/bin/sh', '-c', body],
                [],
                ['it runs a script, whose writes are not declared', true],
            ]);

            // Then - the installer ran once, no removal rights were inferred and the record is gone
            expect(
                [first, second, update, removed].map(([exit, , error]) => [exit, error]),
            ).toStrictEqual([
                [0, ''],
                [0, ''],
                [0, ''],
                [0, ''],
            ]);
            expect([
                dev.ran.filter((line) => line.endsWith(`/bin/sh -c ${body}`)).length,
                installed?.added,
                await recordOf(dev.shelf, context, name),
            ]).toStrictEqual([1, [], undefined]);
        },
    );
});
