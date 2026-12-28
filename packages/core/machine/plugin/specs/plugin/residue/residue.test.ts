import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, plugins, recordOf, removal } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';

const plain = '@fleet/plain';

// value: an Ubuntu that says of one package the status given, until an install of Spwn brings it.
function saying(status: string) {
    const dev = inWorld('linux', {
        beside: new Map([[plain, plugins.get('plain') ?? '']]),
        store: false,
    });
    const run = dev.run.bind(dev);
    Object.defineProperty(dev, 'run', {
        value: async (...[context, ...words]: Parameters<typeof run>) => {
            const ran = await run(context, ...words);
            const lists = words.join(' ').endsWith(String.raw`{Status}\n`);
            return lists && !dev.held.has('apt:plain')
                ? { ...ran, output: `${ran.output}plain\t${status}\n` }
                : ran;
        },
    });
    return dev;
}

describe('residue', () => {
    afterEach(settled);

    // invariant: `apt-get remove` leaves the settings of a package: what Spwn then installs is Spwn's to take back.
    test.each(['deinstall ok config-files', 'unknown ok not-installed'])(
        'a package dpkg says is `%s` is installed with a receipt, and removed by it',
        async (status) => {
            // Given - an Ubuntu where the person removed the package, as they were told to
            const dev = saying(status);

            // When - Spwn installs it, then takes it back
            const [installed, , refusal] = await dev.command(...installing(plain));
            const record = await recordOf(dev.shelf, background(), plain);
            const held = dev.held.has('apt:plain');
            const [removed, , said] = await dev.command(...removal(plain));

            // Then - the receipt names it as Spwn's, and the removal takes it off
            expect([installed, refusal, held, record?.added]).toStrictEqual([
                0,
                '',
                true,
                ['plain'],
            ]);
            expect([removed, said, dev.held.has('apt:plain')]).toStrictEqual([0, '', false]);
        },
    );

    // invariant: a package half there may hold what the person has: it is never counted as absent.
    test('a package dpkg says is half installed stays known', async () => {
        // Given - an Ubuntu whose dpkg was cut in the middle of that package
        const dev = saying('install ok half-configured');

        // When - Spwn installs the plugin
        await dev.command(...installing(plain));

        // Then - no receipt says Spwn brought it
        const record = await recordOf(dev.shelf, background(), plain);
        expect(record?.added ?? []).toStrictEqual([]);
    });
});
