import { button, component, content, dialog, field, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Extension } from '../../../../../../application/fleet/model.ts';
import { fixture, silent, unread } from '../../../tabs/extensions/__tests__/demo.ts';
import { drawn, heard } from '../../../tabs/extensions/__tests__/drawn.tsx';
import { levelled } from '../../../tabs/extensions/__tests__/levelled.ts';
import { ExtensionTab } from '../../../tabs/extensions/extension.tsx';
import { module } from '../page.tsx';

const { Page } = module;
const SAID = 'The engine does not answer.';

async function listedCards() {
    const got = heard();
    const route = { id: 'network', page: 'extension' } as const;

    const result = await component.render(
        drawn(<Page route={route} />, levelled(), got, route),
        async (visitor) => {
            await visitor.see(heading('Extensions'));
        },
    );

    expect(result.content.text).toContain('6 installed');
    expect(result.html.text.match(/class="ecard/gu)?.length).toBe(6);
    expect(result.html.text).toMatch(
        /<button aria-pressed="true" class="ecard on"[^>]*>[\s\S]*?<b>Ports<\/b>/u,
    );
    expect(result.content.text).toMatch(
        /All machines\s+Tailnet only, no public port[\s\S]*Port 8080 shared on the tailnet/u,
    );
    expect([
        result.content.text.includes('On every device; Mac mini and MacBook Pro have their own'),
        result.errors.text,
    ]).toStrictEqual([true, '']);
}

async function openCard() {
    const got = heard();

    await component.render(
        drawn(<Page route={{ page: 'extensions' }} />, levelled(), got),
        async (visitor) => {
            await visitor.click(button('Servers Only on web-server and studio-infrastructure'));
        },
    );

    expect(got.opened).toStrictEqual([{ id: 'servers', page: 'extension' }]);
}

// value: the tab of an extension on the one Mac, where its reading is drawn.
const placeOf = (tab: string) => ({ machine: 'This Mac', page: 'machine', tab }) as const;

describe('page', () => {
    test('is registered for the Extensions page and for one extension', () => {
        // Given - the module of the page
        // Then - its two routes
        expect(module.routes).toStrictEqual(['extensions', 'extension']);
    });

    test(
        'draws one card per extension with its sentence, and the open one levels below',
        listedCards,
    );

    test('the card of a Mac holds what keeps it awake, under the one title of the page', async () => {
        // Given - the page of the extension
        const route = { id: 'awake', page: 'extension' } as const;

        // When - it is drawn
        const result = await component.render(
            drawn(<Page route={route} />, fixture(), heard(), route),
            async (visitor) => {
                await visitor.see(heading('Extensions'));
            },
        );

        // Then - its figure, straight in the card
        expect(result.html.text).toContain('class="kept"');
        expect(result.html.text.match(/<h2>Awake<\/h2>/gu)).toHaveLength(1);
    });

    test('a Spwn too old for the activity is said once above the cards, and no card as a failure', async () => {
        // Given - the Activity of the fleet on an engine that does not know the call
        const route = { id: 'usage', page: 'extension' } as const;
        const result = await component.render(
            drawn(<Page route={route} />, fixture('unserved'), heard(), route),
            async (visitor) => {
                await visitor.see(
                    content(
                        'This Spwn is older and does not give this. Install the latest Spwn to see it.',
                    ),
                );
            },
        );

        // Then - one sentence, a dash on each card that would have measured, and no red dot
        expect(result.content.text.match(/Spwn is older/gu)).toHaveLength(1);
        expect(result.content.text).toContain('—');
        expect(result.html.text).not.toContain('role="status"');
    });

    test('an extensions list not read yet counts a dash, never zero installed', async () => {
        // Given - a fleet whose extensions never answer
        const got = heard();
        const waiting = { ...fixture(), extensions: () => () => undefined };

        // When - the page is drawn
        const result = await component.render(
            drawn(<Page route={{ page: 'extensions' }} />, waiting, got),
            async (visitor) => {
                await visitor.see(heading('Extensions'));
            },
        );

        // Then - the head counts a dash and draws no card
        expect([
            result.content.text.includes('0 installed'),
            result.content.text.includes('— installed'),
            result.html.text.includes('class="ecard'),
        ]).toStrictEqual([false, true, false]);
    });

    test('a card opens its extension in place of the open one', openCard);

    test('the Change… button opens the sheet: the inherited value as placeholder, who it reaches, the command, then Ask', async () => {
        // Given - Ports open
        const got = heard();
        const route = { id: 'network', page: 'extension' } as const;

        // When - the Mac mini's level is changed and set
        const result = await component.render(
            drawn(<Page route={route} />, levelled(), got, route),
            async (visitor) => {
                await visitor.click(button('Change Mac mini and its machines…'));
                await visitor.see(dialog('Ports for Mac mini and its machines'));
                await visitor.see(focused(field('Ports')));
                await visitor.fill(field('Ports'), 'Tailnet and LAN');
                await visitor.see(
                    content(
                        'spwn-next settings set network "Tailnet and LAN" --on mac-mini --with-machines',
                    ),
                );
                await visitor.click(button('Set on Mac mini and its 4 machines'));
                await visitor.gone(dialog('Ports for Mac mini and its machines'));
            },
        );

        // Then - the placeholder and the reach were drawn, and one act was asked with its line
        expect(result.html.text).not.toContain('class="over"');
        expect(got.asked.map((one) => one.command)).toStrictEqual([
            {
                line: 'spwn-next settings set network "Tailnet and LAN" --on mac-mini --with-machines',
            },
        ]);
        expect(got.failed).toStrictEqual([]);
    });

    test('the sheet says the level above as its placeholder and who keeps their own; Escape closes it', async () => {
        // Given - Ports open
        const got = heard();
        const route = { id: 'network', page: 'extension' } as const;

        // When - the sheet of the Mac mini is opened, read, then closed by Escape
        const result = await component.render(
            drawn(<Page route={route} />, levelled(), got, route),
            async (visitor) => {
                await visitor.click(button('Change MacBook Pro and its machines…'));
                await visitor.see(content('Applies to: 1 machine; web-server keeps its own'));
                await visitor.press('Escape');
                await visitor.gone(dialog('Ports for MacBook Pro and its machines'));
                await visitor.see(focused(button('Change MacBook Pro and its machines…')));
            },
        );

        // Then - nothing was asked
        expect(result.errors.text).toBe('');
        expect(got.asked).toStrictEqual([]);
    });

    test('on the engine, the levels are not served: each card keeps its sentence and the button opens its tab', async () => {
        // Given - the fleet as the engine serves it
        const got = heard();
        const route = { id: 'network', page: 'extension' } as const;

        // When - the page is drawn
        const result = await component.render(
            drawn(<Page route={route} />, fixture('unserved'), got, route),
            async (visitor) => {
                await visitor.see(heading('Extensions'));
            },
        );

        // Then - no level is drawn from the fixture, and no command no call forms
        expect(result.content.text).not.toContain('Port 8080 shared on the tailnet');
        expect(result.html.text).toContain('aria-label="Open Ports on Mac mini"');
        expect(result.content.text).not.toContain('Open Ports on');
        expect(result.content.text).not.toContain('spwn settings');
        expect(result.content.text).not.toContain('spwn-next settings');
    });

    test("an extensions list that cannot be read says the engine's sentence with a red dot, never bones", async () => {
        // Given - the extensions never read
        const got = heard();
        const fleet = { ...fixture(), extensions: unread<readonly Extension[]>(SAID) };

        // When - the page is drawn
        const result = await component.render(
            drawn(<Page route={{ page: 'extensions' }} />, fleet, got),
            async (visitor) => {
                await visitor.see(content(SAID));
            },
        );

        // Then - a dash installed, the sentence beside a red dot, no card and no bones
        expect(result.content.text).toContain('— installed');
        expect(result.html.text).toMatch(
            /data-tone="bad"[^>]*><\/i><span class="tx"><b>The engine does not answer\.<\/b>/u,
        );
        expect(result.html.text).not.toContain('class="ecard');
        expect(result.html.text).not.toContain('aria-busy');
    });

    test('an extensions list not answered yet draws its bones, and no sentence', async () => {
        // Given - the extensions not answered yet
        const got = heard();
        const fleet = { ...fixture(), extensions: silent<readonly Extension[]>() };

        // When - the page is drawn
        const result = await component.render(
            drawn(<Page route={{ page: 'extensions' }} />, fleet, got),
            async (visitor) => {
                await visitor.see(heading('Extensions'));
            },
        );

        // Then - the bones alone
        expect(result.html.text).toContain('aria-busy="true"');
        expect(result.html.text).not.toContain('data-tone="bad"');
    });

    test.each([
        ['empty', 'No vault entries listed.'],
        ['unread', SAID],
    ])('keeps vault %s distinct', async (state, text) => {
        // Given - a read on demand
        const route = placeOf('accounts');
        const result = await component.render(
            drawn(
                <ExtensionTab id={route.tab} machine={route.machine} />,
                {
                    ...fixture('real'),
                    passwords: () => (receive) => {
                        receive(
                            state === 'empty'
                                ? { kind: 'read', at: 10, kept: false, value: [] }
                                : { kind: 'unread', said: SAID },
                        );
                        return () => undefined;
                    },
                },
                heard(),
                route,
            ),
            async (visitor) => {
                await visitor.click(button('Vault approvals'));
            },
        );
        // Then - the answer stays with the right machine
        expect(result.content.text).toContain(text);
        expect(result.content.text).toContain('Signed in as alex');
        expect(result.content.text).not.toMatch(/token stays|never copied|written to its disk/u);
    });

    test.each([
        ['accounts', 'GitHub'],
        ['usage', '113'],
        ['awake', 'May sleep'],
        ['automations', 'Docker'],
        ['network', 'AirPlay'],
        ['servers', 'not a server'],
        ['storage', '392'],
    ])('%s shows its own result', async (id, text) => {
        // Given - an installed extension without levels
        const route = placeOf(id);
        const result = await component.render(
            drawn(
                <ExtensionTab id={route.tab} machine={route.machine} />,
                fixture('real'),
                heard(),
                route,
            ),
        );
        // Then - its reading
        expect(result.content.text).toContain(text);
    });

    test('connects the warning to unplanned network access', async () => {
        // Given - the network listeners from the installed extension
        const route = placeOf('network');
        const result = await component.render(
            drawn(
                <ExtensionTab id={route.tab} machine={route.machine} />,
                fixture('real'),
                heard(),
                route,
            ),
        );
        // Then - an explanation, without claiming public accessibility
        expect(result.content.text).toContain('Other devices may reach');
        expect(result.content.text).toContain('30 local');
    });

    test('vault permissions open only on demand', async () => {
        // Given - the Accounts view on the Mac
        const route = placeOf('accounts');
        const fleet = fixture('real');
        let before = 0;
        let reads = 0;
        const result = await component.render(
            drawn(
                <ExtensionTab id={route.tab} machine={route.machine} />,
                {
                    ...fleet,
                    passwords: () => (receive) => {
                        reads += 1;
                        receive({
                            kind: 'read',
                            at: 10,
                            kept: false,
                            value: [{ name: 'Build bot', kind: 'token', purpose: 'Builds' }],
                        });
                        return () => undefined;
                    },
                },
                heard(),
                route,
            ),
            async (visitor) => {
                await visitor.see(content('Signed in as alex'));
                before = reads;
                await visitor.click(button('Vault approvals'));
            },
        );
        // Then - one scoped read for names and purpose
        expect([before, reads]).toStrictEqual([0, 1]);
        expect(result.content.text).toContain('Build bot');
        expect(result.content.text).toContain('Builds');
    });

    test('a non-server offers no inert docs button', async () => {
        // Given - the Mac is not serving
        const route = placeOf('servers');
        const result = await component.render(
            drawn(
                <ExtensionTab id={route.tab} machine={route.machine} />,
                fixture('real'),
                heard(),
                route,
            ),
        );
        // Then - the answer stands on its own
        expect(result.content.text).not.toContain('Docs');
    });

    test('with one Mac, says what each extension is for and leads to it, never a copy of its tabs', async () => {
        // Given - the one Mac, and the address of an extension
        const route = { id: 'storage', page: 'extension' } as const;
        const got = heard();
        const result = await component.render(
            drawn(<Page route={route} />, fixture('real'), got, route),
            async (visitor) => {
                await visitor.click(button('Awake', { exact: false }));
            },
        );

        // Then - seven, each with its sentence, the addressed one marked, and no reading of the Mac
        expect(result.html.text.match(/class="xcard"/gu)).toHaveLength(7);
        expect(result.content.text).toContain(
            'Keep a machine from sleeping while work runs on it.',
        );
        expect(
            result.html.text.match(/aria-current="true"[^>]*>[\s\S]*?<b>Storage/gu),
        ).toHaveLength(1);
        expect(result.content.text).not.toMatch(/May sleep|392/u);
        expect(got.opened).toStrictEqual([{ machine: 'This Mac', page: 'machine', tab: 'awake' }]);
    });
});
