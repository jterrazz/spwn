import { button, component, content, dialog, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { servedOf, UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module as awake } from '../../awake/tab.tsx';
import { module as network } from '../../network/tab.tsx';
import { module as servers } from '../../servers/tab.tsx';
import { module as storage } from '../../storage/tab.tsx';
import { module as usage } from '../../usage/tab.tsx';
import { module as virtual } from '../../virtual/tab.tsx';
import { fixture, once, silent, unread } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const MACHINE = { device: false, id: 'development-linux' } as const;
const DEVICE = { device: true, id: 'mac-mini' } as const;
const SAID = 'The engine does not answer.';

// value: the engine-shaped fleet, whose Mac mini says its memory and what macOS keeps, and none of its machines' own.
function memoryUnserved(): Fleet {
    const devices = once(fixture().devices).map((one) =>
        one.id === 'mac-mini'
            ? {
                  ...one,
                  machines: (servedOf(one.machines) ?? []).map((machine) => ({
                      ...machine,
                      memory: UNSERVED,
                  })),
              }
            : one,
    );
    return {
        ...fixture('unserved'),
        devices: (told) => {
            told({ at: 0, kept: false, kind: 'read', value: devices });
            return () => undefined;
        },
    };
}

async function storageHere() {
    const got = heard();
    const { Tab } = storage;

    const result = await component.render(
        drawn(
            <Tab machine="development-linux" />,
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
            await visitor.see(heading('Setting'));
        },
    );

    expect(result.content.text).toContain(
        'Spwn could not read what its disk holds on development-linux.',
    );
    expect(result.content.text).not.toContain('spwn storage free');
    expect(result.content.text).not.toContain('spwn-next storage free');
    expect(result.content.text).toContain('Read every 5 min');
    expect(result.content.text).not.toContain('03:22');
}

describe('extension', () => {
    test('one tab per extension, each by its id; Keep awake and Virtualization on devices alone', () => {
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
            [awake, virtual, usage].map((one) => [one.applies(DEVICE), one.applies(MACHINE)]),
        ).toStrictEqual([
            [true, false],
            [true, false],
            [true, true],
        ]);
    });

    test('the Usage tab draws its CPU and memory over the span picked, 6 min, 1 h or 24 h', async () => {
        // Given - development-linux, running
        const got = heard();
        const { Tab } = usage;

        // When - the tab is drawn, then 24 h is picked
        const result = await component.render(
            drawn(<Tab machine="development-linux" />, fixture(), got),
            async (visitor) => {
                await visitor.see(heading('CPU'));
                await visitor.click(button('24 h'));
                await visitor.see(content('Memory'));
            },
        );

        // Then - two charts of 60 bars, 24 h pressed, its setting below
        expect(result.html.text.match(/role="img"/gu)?.length).toBe(2);
        expect(result.content.text.match(/24\sh\s*max/gu)?.length).toBe(2);
        expect(result.html.text).toMatch(/aria-pressed="true"[^>]*>24 h</u);
        expect(result.content.text).toMatch(
            /max 100%[\s\S]*Every 2 s while watched, 60 s otherwise/u,
        );
        expect(result.errors.text).toBe('');
    });

    test('a setting says its value, where it comes from in a glyph that opens Why, and Every level', async () => {
        // Given - Network on web-server, changed there
        const got = heard();
        const { Tab } = network;

        // When - the origin glyph is pressed, then Escape
        const result = await component.render(
            drawn(<Tab machine="web-server" />, fixture(), got),
            async (visitor) => {
                await visitor.click(button('Changed here'));
                await visitor.see(dialog('Why this value'));
                await visitor.press('Escape');
                await visitor.gone(dialog('Why this value'));
                await visitor.see(focused(button('Changed here')));
                await visitor.click(button('Every level'));
            },
        );

        // Then - the value, its verb, and Every level opened the extension's page
        expect(result.content.text).toContain('Port 8080 shared on the tailnet');
        expect(result.content.text).toContain("Use All machines' value");
        expect(got.opened).toStrictEqual([{ id: 'network', page: 'extension' }]);
    });

    test('the Why popover marks the winner of the chain All machines › device › machine', async () => {
        // Given - Network on web-server
        const got = heard();
        const { Tab } = network;

        // When - Why opens
        const result = await component.render(
            drawn(<Tab machine="web-server" />, fixture(), got),
            async (visitor) => {
                await visitor.click(button('Changed here'));
                await visitor.see(dialog('Why this value'));
            },
        );

        // Then - three levels, the machine's own marked
        expect(result.html.text).toMatch(
            /<div class="chain"><div class=""><span>All machines<\/span><span>Tailnet only, no public port<\/span><\/div><div class=""><span>MacBook Pro<\/span><span>—<\/span><\/div><div class="won"><span>web-server<\/span>/u,
        );
    });

    test('an extension not set here says where it is set, and offers to set it for this machine', async () => {
        // Given - Servers on development-linux, set on two other machines only
        const got = heard();
        const { Tab } = servers;

        // When - Set for this machine… is pressed
        const result = await component.render(
            drawn(<Tab machine="development-linux" />, fixture(), got),
            async (visitor) => {
                await visitor.click(button('Set for this machine…'));
                await visitor.see(dialog('Servers for development-linux only'));
            },
        );

        // Then - where it is set, and the command
        expect(result.content.text).toContain(
            'Servers is not set for development-linux. Where it is set: only on web-server, studio-infrastructure.',
        );
        expect(result.content.text).toContain(
            'spwn-next settings set servers … --on development-linux',
        );
    });

    test('the Keep awake tab of the Mac mini says until when, and stops through Ask', async () => {
        // Given - the Mac mini kept awake until 18:00
        const got = heard();
        const { Tab } = awake;

        // When - Stop keeping awake… is pressed
        const result = await component.render(
            drawn(<Tab machine="mac-mini" />, fixture(), got),
            async (visitor) => {
                await visitor.see(content('While machines run'));
                await visitor.click(button('Stop keeping awake…'));
                await visitor.see(content('May sleep'));
            },
        );

        // Then - the figure and the rest of its value were said, it may sleep once stopped, one act with its line
        expect(result.content.text).toContain('Until 18:00');
        expect(got.asked.map((one) => one.command)).toStrictEqual([
            { line: 'spwn-next awake off --on mac-mini' },
        ]);
        expect(got.failed).toStrictEqual([]);
    });

    test(
        'a body no read serves draws its empty state, never figures of the fixture, and no command of its own',
        storageHere,
    );

    test('no activity or settings are invented when both are unavailable', async () => {
        // Given - the fleet as the engine serves it
        const got = heard();
        const { Tab } = usage;

        // When - the tab is drawn
        const result = await component.render(
            drawn(<Tab machine="development-linux" />, fixture('unserved'), got),
            async (visitor) => {
                await visitor.see(
                    content(
                        'This Spwn is older and does not give this. Install the latest Spwn to see it.',
                    ),
                );
            },
        );

        // Then - the empty state with its command, no bars
        expect(result.html.text).not.toContain('class="bars"');
        expect(result.content.text).not.toContain('Setting');
        expect(result.content.text).not.toContain('spwn usage');
        expect(result.content.text).not.toContain('spwn-next usage');
        expect(result.content.text).not.toContain('Every 2 s while watched');
    });

    test("a tab whose devices cannot be read says the engine's sentence with a red dot, never bones", async () => {
        // Given - the devices never read
        const got = heard();
        const { Tab } = network;

        // When - the tab is drawn
        const result = await component.render(
            drawn(
                <Tab machine="development-linux" />,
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
                <Tab machine="development-linux" />,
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
            drawn(<Tab machine="development-linux" />, { ...fixture(), devices: silent() }, got),
            async () => {
                await Promise.resolve();
            },
        );

        // Then - the bones alone
        expect(result.html.text).toContain('aria-busy="true"');
        expect(result.html.text).not.toContain('data-tone="bad"');
    });

    test('on the engine, a machine whose memory is not served is a dash in the legend and no share of the bar', async () => {
        // Given - the Mac mini's memory served, its machines' own not
        const got = heard();
        const { Tab } = virtual;

        // When - the Virtualization tab is drawn
        const result = await component.render(
            drawn(<Tab machine="mac-mini" />, memoryUnserved(), got),
            async (visitor) => {
                await visitor.see(heading('Memory'));
            },
        );

        // Then - no machine counts 0 GB, each says a dash, the bar holds macOS alone
        expect(result.html.text).not.toMatch(/\b0\sGB/u);
        expect(result.content.text).toMatch(/development-linux\s+—/u);
        expect(result.html.text).not.toContain('development-linux:');
    });
});
