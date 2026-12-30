import { button, component, content, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module as automations } from '../../automations/tab.tsx';
import { module as awake } from '../../awake/tab.tsx';
import { module as network } from '../../network/tab.tsx';
import { module as servers } from '../../servers/tab.tsx';
import { module as storage } from '../../storage/tab.tsx';
import { module as usage } from '../../usage/tab.tsx';
import { fixture, silent, unread } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const MACHINE = { device: false, id: 'domekitchen-linux' } as const;
const DEVICE = { device: true, id: 'mac-mini' } as const;
const SAID = 'The engine does not answer.';

async function storageHere() {
    // Given - the guest has no disk reading
    const got = heard();
    const { Tab } = storage;

    // When - open Storage for the guest
    const result = await component.render(
        drawn(
            <Tab machine="domekitchen-linux" />,
            {
                ...fixture(),
                storage: () => (heardRow) => {
                    heardRow({ kind: 'read', at: 0, kept: false, value: UNSERVED });
                    return () => undefined;
                },
            },
            got,
        ),
        async (visitor) => {
            await visitor.see(
                content('Spwn could not read what its disk holds on domekitchen-linux.'),
            );
        },
    );

    // Then - the tab explains which disk could not be read and offers no invented cleanup or schedule
    expect(result.content.text).not.toContain('spwn storage free');
    expect(result.content.text).not.toContain('spwn-next storage free');
    expect(result.content.text).not.toContain('03:22');
}

describe('extension', () => {
    test('one tab per extension, each by its id; Awake on devices alone', () => {
        // Given - the tabs of the extensions
        // Then - their ids, and where each applies
        expect([usage.id, usage.kind, storage.id, network.id, servers.id]).toStrictEqual([
            'usage',
            'extension',
            'storage',
            'network',
            'servers',
        ]);
        expect(
            [awake, usage].map((one) => [one.applies(DEVICE), one.applies(MACHINE)]),
        ).toStrictEqual([
            [true, false],
            [true, true],
        ]);
    });

    test('the Automations tab is offered on Macs, and on no Linux machine', () => {
        // Given - a Linux machine, a macOS one, one whose system is not known yet, and a device
        const places = [
            { ...MACHINE, system: 'linux' },
            { ...MACHINE, system: 'macos' },
            MACHINE,
            DEVICE,
        ] as const;

        // Then - only the first has no such tab, and the tab says whom it is for
        expect(places.map((place) => automations.applies(place))).toStrictEqual([
            false,
            true,
            true,
            true,
        ]);
        expect([automations.only, awake.only]).toStrictEqual(['Macs', 'the Mac itself']);
    });

    test('the Activity tab draws its load and memory over the span picked, 6 min, 1 h or 24 h', async () => {
        // Given - domekitchen-linux, running
        const got = heard();
        const { Tab } = usage;

        // When - the tab is drawn, then 24 h is picked
        const result = await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fixture(), got),
            async (visitor) => {
                await visitor.see(heading('Load'));
                await visitor.click(button('24 h'));
                await visitor.see(content('Memory'));
            },
        );

        // Then - two charts of 60 bars, 24 h pressed
        expect(result.html.text.match(/role="img"/gu)?.length).toBe(2);
        expect(result.content.text.match(/24\sh\s*Peak \d+%/gu)?.length).toBe(1);
        expect(result.content.text.match(/24\sh\s*max/gu)?.length).toBe(1);
        expect(result.html.text).toMatch(/aria-pressed="true"[^>]*>24 h</u);
        expect(result.errors.text).toBe('');
    });

    test('the Awake tab of the Mac mini says until when, and stops through Ask', async () => {
        // Given - the Mac mini kept awake until 18:00
        const got = heard();
        const { Tab } = awake;

        // When - Stop keeping awake… is pressed
        await component.render(
            drawn(<Tab machine="mac-mini" />, fixture(), got),
            async (visitor) => {
                await visitor.see(content('Until 18:00'));
                await visitor.click(button('Stop keeping awake…'));
                await visitor.see(content('May sleep'));
            },
        );

        // Then - the figure was said, it may sleep once stopped: one act with its line
        expect(got.asked.map((one) => one.command)).toStrictEqual([
            { line: 'spwn-next awake off --on mac-mini' },
        ]);
        expect(got.failed).toStrictEqual([]);
    });

    test(
        'a body no read serves draws its empty state, never figures of the fixture, and no command of its own',
        storageHere,
    );

    test('no activity is invented when it is unavailable', async () => {
        // Given - the fleet as the engine serves it
        const got = heard();
        const { Tab } = usage;

        // When - the tab is drawn
        const result = await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fixture('unserved'), got),
            async (visitor) => {
                await visitor.see(
                    content('This is another version of Spwn. Update it to see this.'),
                );
            },
        );

        // Then - the empty state with its command, no bars
        expect(result.html.text).not.toContain('class="bars"');
        expect(result.content.text).not.toContain('spwn usage');
        expect(result.content.text).not.toContain('spwn-next usage');
    });

    test("a tab whose devices cannot be read says the engine's sentence with a red dot, never bones", async () => {
        // Given - the devices never read
        const got = heard();
        const { Tab } = network;

        // When - the tab is drawn
        const result = await component.render(
            drawn(
                <Tab machine="domekitchen-linux" />,
                { ...fixture(), devices: unread(SAID) },
                got,
            ),
            async (visitor) => {
                await visitor.see(content(SAID));
            },
        );

        // Then - the sentence beside a red dot, and no bones
        expect(result.html.text).toMatch(
            /data-tone="bad"[^>]*><\/i><span class="tx"><b>The engine does not answer\.<\/b>/u,
        );
        expect(result.html.text).not.toContain('aria-busy');
    });

    test("a tab whose extensions cannot be read says the engine's sentence with a red dot, never bones", async () => {
        // Given - the extensions never read
        const got = heard();
        const { Tab } = usage;

        // When - the tab is drawn
        const result = await component.render(
            drawn(
                <Tab machine="domekitchen-linux" />,
                { ...fixture(), extensions: unread(SAID) },
                got,
            ),
            async (visitor) => {
                await visitor.see(content(SAID));
            },
        );

        // Then - the sentence beside a red dot, and no bones
        expect(result.html.text).toContain('data-tone="bad"');
        expect(result.html.text).not.toContain('aria-busy');
    });

    test('a tab whose reads have not answered draws its bones, and no sentence', async () => {
        // Given - the devices not answered yet
        const got = heard();
        const { Tab } = network;

        // When - the tab is drawn
        const result = await component.render(
            drawn(<Tab machine="domekitchen-linux" />, { ...fixture(), devices: silent() }, got),
            async () => {
                await Promise.resolve();
            },
        );

        // Then - the bones alone
        expect(result.html.text).toContain('aria-busy="true"');
        expect(result.html.text).not.toContain('data-tone="bad"');
    });
});
