import { button, component, content, dialog, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { module as awake } from '../../awake/tab.tsx';
import { module as backups } from '../../backups/tab.tsx';
import { module as network } from '../../network/tab.tsx';
import { module as servers } from '../../servers/tab.tsx';
import { module as storage } from '../../storage/tab.tsx';
import { module as usage } from '../../usage/tab.tsx';
import { module as virtual } from '../../virtual/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const MACHINE = { device: false, id: 'development-linux' } as const;
const DEVICE = { device: true, id: 'mac-mini' } as const;

describe('extension', () => {
    test('one tab per extension, each by its id; Keep awake and Virtualization on devices alone', () => {
        // Given - the tabs of the extensions
        // Then - their ids, and where each applies
        expect([
            usage.id,
            usage.kind,
            storage.id,
            network.id,
            backups.id,
            servers.id,
        ]).toStrictEqual(['usage', 'extension', 'storage', 'network', 'backups', 'servers']);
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
        expect(result.content.text.match(/24\sh ago/gu)?.length).toBe(2);
        expect(result.html.text).toMatch(/aria-pressed="true"[^>]*>24 h</u);
        expect(result.content.text).toMatch(
            /max 100\s%[\s\S]*Every 2 s while watched, 60 s otherwise/u,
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
        expect(result.content.text).toContain('spwn set servers … --for development-linux');
    });

    test('the Keep awake tab of the Mac mini says until when, and stops through Ask', async () => {
        // Given - the Mac mini kept awake until 18:00
        const got = heard();
        const { Tab } = awake;

        // When - Stop keeping awake… is pressed
        const result = await component.render(
            drawn(<Tab machine="mac-mini" />, fixture(), got),
            async (visitor) => {
                await visitor.click(button('Stop keeping awake…'));
            },
        );

        // Then - the figure, the rest of its value, one act with its line
        expect(result.content.text).toContain('Until 18:00');
        expect(result.content.text).toContain('While machines run');
        expect(got.asked.map((one) => one.command)).toStrictEqual([
            { line: 'spwn set awake off --for mac-mini' },
        ]);
        expect(got.failed).toStrictEqual([]);
    });

    test('a body no read serves draws its empty state with its command, never figures of the fixture', async () => {
        // Given - Backups on development-linux
        const got = heard();
        const { Tab } = backups;

        // When - the tab is drawn
        const result = await component.render(
            drawn(<Tab machine="development-linux" />, fixture(), got),
            async (visitor) => {
                await visitor.see(heading('Setting'));
            },
        );

        // Then - the empty state and the setting, no backup time
        expect(result.content.text).toContain('spwn backups development-linux');
        expect(result.content.text).toContain('Every night at 03:00, 7 kept');
        expect(result.content.text).not.toContain('03:22');
    });

    test('on the engine, Usage draws no chart and its setting is a dash', async () => {
        // Given - the fleet as the engine serves it
        const got = heard();
        const { Tab } = usage;

        // When - the tab is drawn
        const result = await component.render(
            drawn(<Tab machine="development-linux" />, fixture('unserved'), got),
            async (visitor) => {
                await visitor.see(heading('Setting'));
            },
        );

        // Then - the empty state with its command, no bars
        expect(result.html.text).not.toContain('class="bars"');
        expect(result.content.text).toContain('spwn usage development-linux');
        expect(result.content.text).not.toContain('Every 2 s while watched');
    });
});
