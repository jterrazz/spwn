import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { BackgroundJob, Serving } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module as automations } from '../../automations/tab.tsx';
import { module as awake } from '../../awake/tab.tsx';
import { module as servers } from '../../servers/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const working = (value: readonly BackgroundJob[]): Fleet => ({
    ...fixture('real'),
    automations: () => (told) => {
        told({ at: 0, kept: false, kind: 'read', value });
        return () => undefined;
    },
});

const kept = (value: Serving): Fleet => ({
    ...fixture('real'),
    servers: () => (told) => {
        told({ at: 0, kept: false, kind: 'read', value });
        return () => undefined;
    },
});

describe('offer', () => {
    test('a Mac that may sleep is kept awake by a press, once asked', async () => {
        // Given - the Mac mini, let sleep first
        const got = heard();
        const { Tab } = awake;
        const result = await component.render(
            drawn(<Tab machine="mac-mini" />, fixture(), got),
            async (visitor) => {
                await visitor.click(button('Stop keeping awake…'));
                await visitor.click(button('Keep awake…'));
                await visitor.see(button('Stop keeping awake…'));
            },
        );

        // Then - it is held until an hour, and the question named the Mac and the term
        expect(result.content.text).toMatch(/Until \d\d:\d\d/u);
        expect(got.asked.at(-1)?.title).toBe('Keep Mac mini awake for 4 hours?');
    });

    test('the while is chosen in place, and both the act and its line follow it', async () => {
        // Given - this Mac, which may sleep
        const got = heard();
        const { Tab } = awake;
        const result = await component.render(
            drawn(<Tab machine="This Mac" />, fixture('real'), got),
            async (visitor) => {
                await visitor.select(field('How long'), 'Until midnight');
                await visitor.click(button('Keep awake…'));
            },
        );

        // Then - midnight is what is asked, what is said and what the terminal line keeps
        expect(got.asked.map((act) => [act.call.inputs.for, act.title])).toStrictEqual([
            ['until 0:00', 'Keep Mac Mini awake until midnight?'],
        ]);
        expect(result.html.text).toContain('awake keep until 0:00 --on');
    });

    test('a machine becomes a server by a press that asks its name', async () => {
        // Given - this Mac, which is no server
        const got = heard();
        const { Tab } = servers;
        await component.render(
            drawn(<Tab machine="This Mac" />, fixture('real'), got),
            async (visitor) => {
                await visitor.click(button('Make it a server…'));
            },
        );

        // Then - the question asks for the name the page shows
        expect(got.asked.map((act) => [act.call.name, act.typed])).toStrictEqual([
            ['servers.enable', 'Mac Mini'],
        ]);
    });

    test('a server nobody approved is kept running by a press that asks its name', async () => {
        // Given - a machine its Machinefile marks as a server, with no yes to keep it running
        const got = heard();
        const { Tab } = servers;
        const waiting = kept({
            answersIn: UNSERVED,
            checked: 0,
            health: 'its check answers',
            keeps: { says: 'Not kept running until you approve it.', tone: 'off', waits: true },
            server: true,
            uptime: UNSERVED,
        });
        const result = await component.render(
            drawn(<Tab machine="This Mac" />, waiting, got),
            async (visitor) => {
                await visitor.click(button('Keep it running…'));
            },
        );

        // Then - the question asks for the name the page shows, and the command is folded under the button
        expect(got.asked.map((act) => [act.call.name, act.typed])).toStrictEqual([
            ['servers.enable', 'Mac Mini'],
        ]);
        expect(result.content.text).toContain('In a terminal');
        expect(result.html.text).toContain('servers enable --on "This Mac" --confirm "This Mac"');
        expect(result.html.text).not.toContain('servers disable');
    });

    test('a place the source carries no act for shows its line alone', async () => {
        // Given - an engine that carries no act here
        const { Tab } = servers;
        const result = await component.render(
            drawn(<Tab machine="This Mac" />, { ...fixture('real'), built: () => false }, heard()),
            async (visitor) => {
                await visitor.see(content('In a terminal'));
            },
        );

        // Then - no button that could not work
        expect(result.content.text).not.toContain('Make it a server…');
    });

    test('names what failed first, then the apps, and folds the rest', async () => {
        // Given - one failed job, two of one app and one of none
        const { Tab } = automations;
        const result = await component.render(
            drawn(
                <Tab machine="This Mac" />,
                working([
                    { broken: true, name: 'com.example.sync', state: 'Last run failed' },
                    { app: 'Docker', name: 'a', running: true, state: 'Running' },
                    { app: 'Docker', name: 'b', state: 'Waiting' },
                    { name: 'com.example.agent', state: 'Waiting' },
                ]),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(content('1 job to look at'));
            },
        );

        // Then - in that order, the last one under its count
        expect(result.content.text).toMatch(
            /1 job to look at\s*4 jobs · 1 running now\s*com\.example\.sync\s*Last run failed\s*Docker\s*Running · 2 jobs\s*1 other job Spwn does not recognise/u,
        );
    });
});
