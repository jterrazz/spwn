import { settled } from '@spwn/test/double';

import { machineOf } from '../../../../../extension/__tests__/support/machine.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../../kernel/failure/mode.ts';
import {
    address,
    bench,
    fetchedPlugin,
    fetchOf,
    installing,
} from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { planChanged } from '../../../contract/modes.ts';
import { worded } from '../../../internal/application/already.ts';
import { digestOf, seenOf } from '../../../internal/application/seen.ts';
import { addressed, addressIn } from '../../../internal/domain/bounded.ts';
import { packaged } from '../../../internal/domain/providers/package.ts';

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
                seenOf(digest, machineOf(), steps);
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

    // invariant: saying why a step is there changes its words alone: the address its command is handed stays with it.
    test('a package of a plugin that says why others need it is still handed its address', () => {
        // Given - the step of a package, with its address on its input
        const step = packaged('app', { url: whole });

        // When - it is said with a reason
        const [said] = worded('app', [{ fetched: false, plugin: 'app', step }], {
            already: undefined,
            fresh: undefined,
            why: 'It needs the app.',
        });

        // Then - the installer gets the full URL on its input and only the redacted URL is shown
        const input = said?.step.input();
        expect(input).toBe(step.input());
        expect(new TextDecoder().decode(input?.reveal())).toBe(`url = "${whole}"\n`);
        expect(said?.step.root()).toBe(true);
        expect(said?.step.does()).toBe(
            "install the package https://get.example/install.sh?withheld with macOS's installer for app, the rest of its address given privately: It needs the app",
        );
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

    test('two plans that differ in the hidden part of an address alone are two plans', () => {
        // Given - a package at one address, and at the same with another secret
        const [once, twice, other] = [whole, whole, `${whole}s`].map((url) =>
            digestOf(machineOf(), [{ plugin: 'app', step: packaged('app', { url }) }]),
        );

        // Then - each has its own digest, the same each time it is read
        expect([once === twice, once === other]).toStrictEqual([true, false]);
    });

    test('an address that writes a quote, a backslash or a line stays one value of what curl reads', () => {
        // Given - an address that would end its value and name an option of its own
        const sly = `${address}?k="\\\n-o /tmp/taken`;

        // When - it is made the input of curl
        const input = addressed(sly);

        // Then - one line, its quotes escaped, and the address is read back as it was written
        expect(new TextDecoder().decode(input.reveal())).toBe(
            `${String.raw`url = "${address}?k=\"\\\n-o /tmp/taken"`}\n`,
        );
        expect(addressIn(input)).toBe(sly);
    });
});
