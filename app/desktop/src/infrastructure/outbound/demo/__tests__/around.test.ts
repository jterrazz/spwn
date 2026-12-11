import type { Asked, PageRead, Stage } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Mac } from '../../../../application/gateway/shell.ts';
import { demoEngine } from '../demo.ts';

function read(page: string, asked: Asked, mac?: Mac): PageRead {
    let heard: PageRead = { state: 'loading' };
    demoEngine(
        'drawn',
        [],
        {},
        { app: 'Spwn', allow: () => undefined, ...(mac === undefined ? {} : { mac }) },
    ).read(page, asked, (answer) => {
        heard = answer;
    });
    return heard;
}

type Walked = { badge: unknown; needed: unknown; rail: readonly string[] };

function step(page: string, mac?: Mac): undefined | Walked {
    const answer = read(page, {}, mac);
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps'
        ? {
              badge: walk.on.badge,
              needed: walk.on.needed,
              rail: walk.steps.map((one: Stage) => one.label),
          }
        : undefined;
}

function tabs(answer: PageRead): unknown {
    return answer.state === 'read' ? answer.document.tabs : undefined;
}

const GB = 1000 ** 3;

describe('around', () => {
    test('the Guide checks this Mac: Apple silicon, and the room on its disk for machines', async () => {
        // Given - an Apple silicon Mac with room, one with too little, an Intel Mac, and one the app did not read
        const roomy = step('around/guide/this-mac', { chip: 'apple', free: 182 * GB });
        const tight = step('around/guide/this-mac', { chip: 'apple', free: 21 * GB });
        const intel = step('around/guide/this-mac', { chip: 'other', free: 500 * GB });
        const unread = step('around/guide/this-mac');

        // Then - each says what was found, and the step is the fourth of six, before the name of this Mac
        expect(roomy).toStrictEqual({
            badge: { text: 'Apple silicon · 182 GB free', tone: 'ok' },
            needed: 'Step 4 of 6 · needed to run machines',
            rail: [
                'Open at login',
                'Notifications',
                'Local Network',
                'This Mac',
                "This Mac's name",
                'Ready',
            ],
        });
        expect([tight, intel, unread].map((one) => one?.badge)).toStrictEqual([
            { text: '21 GB free, 50 GB needed', tone: 'warn' },
            { text: 'Not Apple silicon', tone: 'bad' },
            { text: 'Not read', tone: 'plain' },
        ]);
    });

    test('settings shows the hypervisor in use and what it rests on, and lists the others as not to be chosen', async () => {
        // Given - Settings read as first asked, then under its tab Hypervisor
        const first = read('around/settings', {});
        const hypervisor = read('around/settings', { tabs: 'hypervisor' });

        // Then - Permissions first; Hypervisor names Tart, its unread version and trust, its parts, and KVM unchosen
        expect(tabs(first)).toStrictEqual({
            options: [
                { id: 'permissions', label: 'Permissions' },
                { id: 'hypervisor', label: 'Hypervisor' },
            ],
            picked: 'permissions',
        });
        expect(tabs(hypervisor)).toMatchObject({ picked: 'hypervisor' });
        const text = JSON.stringify(hypervisor);
        const said = ['Tart', 'In use · trust not read', 'KVM', 'After the beta', '/usr/bin/curl'];
        expect(said.filter((one) => !text.includes(one))).toStrictEqual([]);
        expect([text.includes('"kind":"action"'), text.includes('2.42')]).toStrictEqual([
            false,
            false,
        ]);
    });

    test('allow for the notifications reaches the ask of the shell, and a launch or another ask does not', async () => {
        // Given - the demo launched as the window launches it, Permissions and the Guide read
        let asked = 0;
        const demo = demoEngine(
            'drawn',
            [],
            {},
            {
                app: 'Spwn',
                allow: () => {
                    asked += 1;
                },
            },
        );
        demo.follow(() => undefined);
        demo.navigate(() => undefined);
        demo.list(() => undefined);
        for (const page of ['around/settings', 'around/guide', 'around/guide/notifications']) {
            demo.read(page, {}, () => undefined);
        }
        const launched = asked;

        // When - Local Network is asked, then Allow is pressed for the notifications
        const allow = {
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
        } as const;
        const other = await demo.act({ ...allow, target: 'Local Network' });
        const afterOther = asked;
        const allowed = await demo.act({ ...allow, target: 'Notifications' });

        // Then - nothing asked at launch nor for Local Network, and Allow asked once, saying macOS asks now
        expect([launched, afterOther, asked]).toStrictEqual([0, 0, 1]);
        expect(other.state).toBe('done');
        expect(allowed).toStrictEqual({
            says: 'macOS asks you now whether Spwn may post notifications',
            state: 'done',
        });
    });
});
