import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import { debian, library } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';

afterEach(settled);

describe('refused', () => {
    afterEach(released);

    // invariant: a build guest is no machine to any lookup by name, whoever asks: a beat and a switch of an extension
    // that name it are refused extension.no-machine and write no row, while a machine of the owner's is reached as it
    // was (LA-L9E: the refusal sits in the one lookup by name, not in each caller).
    test('a beat and a switch of an extension that name a build guest are refused extension.no-machine, and write no row; a machine of the owner is not refused', async () => {
        // Given - the composed core over example, a machine dev and a build guest build-dev, both running
        const on = await fleet(
            [
                { name: 'dev', running: true, whole: true },
                { built: true, name: 'build-dev', running: true, whole: true },
            ],
            { besides: library, extensions: [example()], guests: debian([]) },
        );
        const before = await on.rows();

        // When - a beat, a switch off and a switch on each name the build guest, then a beat names dev
        const told = [
            await on.run('engine', 'beat', 'build-dev'),
            await on.run('extensions', 'off', 'example', '--machine', 'build-dev'),
            await on.run('extensions', 'on', 'example', '--machine', 'build-dev'),
        ].map((one) => [one[0], one[2]]);
        const after = await on.rows();
        const owned = await on.run('engine', 'beat', 'dev');

        // Then - the three are refused as no machine and wrote nothing, and dev is not refused so
        expect(told).toStrictEqual(
            Array.from({ length: 3 }, () => [2, 'extension.no-machine: build-dev']),
        );
        expect([
            after.length - before.length,
            owned[2].startsWith('extension.no-machine'),
        ]).toStrictEqual([0, false]);
    });
});
