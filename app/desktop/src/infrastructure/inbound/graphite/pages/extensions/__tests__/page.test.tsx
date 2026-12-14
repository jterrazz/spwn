import { button, component, content, dialog, field, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Extension } from '../../../../../../application/fleet/model.ts';
import { fixture, silent, unread } from '../../../tabs/extensions/__tests__/demo.ts';
import { drawn, heard } from '../../../tabs/extensions/__tests__/drawn.tsx';
import { module } from '../page.tsx';

const { Page } = module;
const SAID = 'The engine does not answer.';

describe('page', () => {
    test('is registered for the Extensions page and for one extension', () => {
        // Given - the module of the page
        // Then - its two routes
        expect(module.routes).toStrictEqual(['extensions', 'extension']);
    });

    test('draws one card per extension with its sentence, and the open one levels below', async () => {
        // Given - the demo's fleet, Network open
        const got = heard();
        const route = { id: 'network', page: 'extension' } as const;

        // When - the page is drawn
        const result = await component.render(
            drawn(<Page route={route} />, fixture(), got, route),
            async (visitor) => {
                await visitor.see(heading('Extensions'));
            },
        );

        // Then - nine cards, Network pressed, its levels from All machines down
        expect(result.content.text).toContain(
            '9 installed · each one is also a tab on the machines it applies to',
        );
        expect(result.html.text.match(/class="ecard/gu)?.length).toBe(9);
        expect(result.html.text).toMatch(
            /<button aria-pressed="true" class="ecard on"[^>]*>[\s\S]*?<b>Network<\/b>/u,
        );
        expect(result.content.text).toMatch(
            /All machines\s+Tailnet only, no public port[\s\S]*Port 8080 shared on the tailnet/u,
        );
        expect([
            result.content.text.includes('Mac mini, MacBook Pro, Mac mini (old) · devices only'),
            result.errors.text,
        ]).toStrictEqual([true, '']);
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

    test('a card opens its extension in place of the open one', async () => {
        // Given - the Extensions page
        const got = heard();

        // When - the Backups card is pressed
        await component.render(
            drawn(<Page route={{ page: 'extensions' }} />, fixture(), got),
            async (visitor) => {
                await visitor.click(
                    button('Backups Only on Mac mini, development-linux, web-server'),
                );
            },
        );

        // Then - the route names Backups
        expect(got.opened).toStrictEqual([{ id: 'backups', page: 'extension' }]);
    });

    test('the Change… button opens the sheet: the inherited value as placeholder, who it reaches, the command, then Ask', async () => {
        // Given - Network open
        const got = heard();
        const route = { id: 'network', page: 'extension' } as const;

        // When - the Mac mini's level is changed and set
        const result = await component.render(
            drawn(<Page route={route} />, fixture(), got, route),
            async (visitor) => {
                await visitor.click(button('Change Mac mini and its machines…'));
                await visitor.see(dialog('Network for Mac mini and its machines'));
                await visitor.see(focused(field('Network')));
                await visitor.fill(field('Network'), 'Tailnet and LAN');
                await visitor.see(
                    content(
                        'spwn settings set network "Tailnet and LAN" --on mac-mini --with-machines',
                    ),
                );
                await visitor.click(button('Set on Mac mini and its 4 machines'));
                await visitor.gone(dialog('Network for Mac mini and its machines'));
            },
        );

        // Then - the placeholder and the reach were drawn, and one act was asked with its line
        expect(result.html.text).not.toContain('class="over"');
        expect(got.asked.map((one) => one.command)).toStrictEqual([
            { line: 'spwn settings set network "Tailnet and LAN" --on mac-mini --with-machines' },
        ]);
        expect(got.failed).toStrictEqual([]);
    });

    test('the sheet says the level above as its placeholder and who keeps their own; Escape closes it', async () => {
        // Given - Network open
        const got = heard();
        const route = { id: 'network', page: 'extension' } as const;

        // When - the sheet of the Mac mini is opened, read, then closed by Escape
        const result = await component.render(
            drawn(<Page route={route} />, fixture(), got, route),
            async (visitor) => {
                await visitor.click(button('Change MacBook Pro and its machines…'));
                await visitor.see(content('Applies to: 1 machine; web-server keeps its own'));
                await visitor.press('Escape');
                await visitor.gone(dialog('Network for MacBook Pro and its machines'));
                await visitor.see(focused(button('Change MacBook Pro and its machines…')));
            },
        );

        // Then - nothing was asked
        expect(result.errors.text).toBe('');
        expect(got.asked).toStrictEqual([]);
    });

    test('on the engine, the levels are not served: each card keeps its sentence and the levels say so', async () => {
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
        expect(result.content.text).toContain('The levels of Network are not read yet');
        expect(result.content.text).not.toContain('spwn settings');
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
});
