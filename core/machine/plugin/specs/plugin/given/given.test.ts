import { settled } from '@spwn/test/double';

import { held } from '../../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../../kernel/failure/mode.ts';
import { planChanged } from '../../../contract/modes.ts';
import { seenOf } from '../../../internal/application/seen.ts';
import { packaged } from '../../../internal/domain/providers/pkg.ts';
import { address, bench, fetchedPlugin, fetchOf, installing } from '../__setup__/bench.ts';
import { inWorld } from '../__setup__/store.ts';

// value: a secret of no shape the screen knows.
const planted = ['orchid', 'lantern', 'velvet'].join('-');
const whole = `${address}?k=${planted}`;
const body = 'echo installed\n';

function refusedMode(work: () => void): Mode | undefined {
    try {
        work();
    } catch (error) {
        return held(error)?.mode;
    }
    return undefined;
}

// value: a package of macOS at an address, by a plugin of the Library.
const boxed = (from: string): string =>
    `kind: plugin\nsummary: 'An app.'\napp:\n    installed-if: { path: /Applications/App.app }\n    install:\n        pkg:\n            url: '${from}'\n`;

describe('given', () => {
    afterEach(settled);

    test('a plan with a hidden address read before the engine started again is to be read again, never said to have changed', async () => {
        // Given - the digest an engine that ended gave, of a plan that hides its address and of one that hides none
        const digest = '0123456789abcdef';
        const told = [whole, address].map((url) => {
            const steps = [{ plugin: 'app', step: packaged('app', { url }) }];
            return refusedMode(() => {
                seenOf(digest, 'mac', steps);
            });
        });

        // Then - both are the same refusal, and only the second says that something changed
        expect(told.map((mode) => mode?.code)).toStrictEqual([planChanged.code, planChanged.code]);
        expect(told[0]?.when).toBe(
            'read the plan again, nothing ran: it holds an address given privately, which Spwn forgets when it starts again',
        );
        expect(told[0]?.repair).toBe(planChanged.repair);
        expect(told[1]?.when).toBe(planChanged.when);
    });

    test('no word of any command holds a hidden part of the address, of a script or of a package', async () => {
        // Given - a script on dev, and a package on a Mac, each at an address with a secret
        const { dev, root } = bench();
        root.library.set(
            'fetched',
            fetchedPlugin.replace(address, () => whole),
        );
        dev.answer(body, 0, ...fetchOf(whole)).answer('', 0, '/bin/sh', '-c', body);
        const from = `https://get.example/app.pkg?k=${planted}`;
        const mac = inWorld('macos', {
            beside: new Map([['@fleet/app', boxed(from)]]),
            store: false,
        });

        // When - each is installed
        await dev.command(...installing('fetched'));
        await mac.command(...installing('@fleet/app'));

        // Then - each was handed its address after its words, on its input, and no word holds a hidden part
        const ran = [...dev.ran, ...mac.ran].map((line) => line.split(' < '));
        expect(ran.flatMap(([, input]) => input ?? []).toSorted()).toStrictEqual(
            [from, whole].map((one) => `url = "${one}"`).toSorted(),
        );
        expect(ran.map(([words]) => words).join(' ')).not.toContain(planted);
    });
});
