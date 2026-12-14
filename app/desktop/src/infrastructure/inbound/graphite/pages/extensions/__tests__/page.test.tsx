import { button, component, content, dialog, field, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { fixture } from '../../../tabs/extensions/__tests__/demo.ts';
import { drawn, heard } from '../../../tabs/extensions/__tests__/drawn.tsx';
import { module } from '../page.tsx';

const { Page } = module;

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
                    content('spwn set network "Tailnet and LAN" --for mac-mini --with-machines'),
                );
                await visitor.click(button('Set on Mac mini and its 4 machines'));
                await visitor.gone(dialog('Network for Mac mini and its machines'));
            },
        );

        // Then - the placeholder and the reach were drawn, and one act was asked with its line
        expect(result.html.text).not.toContain('class="over"');
        expect(got.asked.map((one) => one.command)).toStrictEqual([
            { line: 'spwn set network "Tailnet and LAN" --for mac-mini --with-machines' },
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

        // Then - no level is drawn from the fixture, and the empty state names the command
        expect(result.content.text).not.toContain('Port 8080 shared on the tailnet');
        expect(result.content.text).toContain('spwn settings show network');
    });
});
