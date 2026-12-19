import type { Asked } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Granted, Reached } from '../../../../application/gateway/shell.ts';
import { framed } from '../framed.ts';
import {
    apple,
    asking,
    NONE,
    permitting,
    read,
    readSettled,
    showing,
    TRY,
    unknown,
} from './framed.fixtures.ts';

// value: every permission read granted.
const ALL: Granted = { login: 'granted', notifications: 'granted', 'touch-id': 'granted' };

// value: what the shell read and what a try of Local Network found, one case per state the pages say.
const CASES: readonly (readonly [said: Granted | undefined, tried: Reached | undefined])[] = [
    [undefined, undefined],
    [NONE, undefined],
    [{ ...NONE, login: 'denied' }, 'refused-or-unreachable'],
    [NONE, 'not-yet'],
    [NONE, 'unread'],
    [ALL, 'allowed'],
    [{ ...ALL, notifications: 'not-asked' }, 'allowed'],
];

// value: the pages of the desktop's own: each step of the Guide, and both tabs of Settings.
const PAGES: readonly (readonly [page: string, asked: Asked])[] = [
    ...['', '/notifications', '/local-network', '/this-mac', '/name', '/ready'].map(
        (step) => [`around/guide${step}`, {}] as const,
    ),
    ['around/settings', {}],
    ['around/settings', { tabs: 'hypervisor' }],
];

// value: every page of the desktop's own as the window of `app` draws it, in each case, with what each press of Local
// value: Network's Ask answered.
async function everyPage(app: string): Promise<string> {
    const drawn: string[] = [];
    for (const [said, tried] of CASES) {
        const shell = permitting(said, tried === undefined ? [] : [tried]);
        const engine = framed(
            asking().engine,
            { app, mac: apple },
            showing({ name: 'Tart', trust: 'untrusted', version: '2.42.0' }).read,
            shell.permitted,
        );
        if (tried !== undefined) {
            drawn.push(JSON.stringify(await engine.act(TRY)));
        }
        for (const [page, asked] of PAGES) {
            drawn.push(JSON.stringify(await readSettled(engine, page, asked)));
        }
    }
    return drawn.join('\n');
}

describe('settings', () => {
    test('the engine path’s Permissions says the command that reads them with no Markdown drawn raw', () => {
        // Given - Settings on the engine path, as its permissions are not read
        const engine = framed(asking().engine, { app: 'Spwn' }, unknown);
        const text = JSON.stringify(read(engine, 'around/settings'));

        // Then - it names the command, and holds no backtick
        expect(text).toContain('The command spwn-next permissions list reads them.');
        expect(text).not.toContain('`');
    });

    // invariant: every page of the desktop's own, each step of the Guide in every state it is read in and both tabs of
    // invariant: Settings, names the app the window is drawn in: the release's Spwn says each sentence as written,
    // invariant: next's Spwn Next names itself and never the product's word alone (plan amendment 191).
    test.each(['Spwn', 'Spwn Next'])(
        '%s: every step of the Guide and every tab of Settings names the app the window is drawn in',
        async (app) => {
            // Given - the window of the channel's app, over every state the shell and the engine's tree can say

            // When - every page of the desktop's own is read in each
            const drawn = await everyPage(app);

            // Then - the sentences that name the app name it, and none names the product's word apart from it
            const alone = /\bSpwn\b(?! Next)/gv;
            const expected = [
                `What macOS lets ${app} do`,
                `What it lets ${app} do`,
                `${app} reaches the VMs it runs on this Mac and your Macs nearby.`,
                `${app} tells you when a long act ends or needs you.`,
                `${app} cannot reach the machines it runs.`,
                `${app} runs its machines with one hypervisor.`,
                `${app}'s own copy of Tart`,
                `Placed in ${app}'s own folder`,
                `${app} runs. Every permission is granted.`,
                `${app} runs. Every permission it needs is granted.`,
                `${app} runs. Local Network is not known yet: its step asks it.`,
                `${app} runs. What macOS lets it do is not read here yet.`,
                `untrusted: ${app} will not run its copy`,
                `The ask answered nothing ${app} can read`,
                `macOS gives ${app} no read of it.`,
                `Local Network is allowed: macOS lets ${app} through.`,
            ];
            expect({
                missing: expected.filter((sentence) => !drawn.includes(sentence)),
                unnamed:
                    app === 'Spwn'
                        ? []
                        : [
                              ...new Set(
                                  [...drawn.matchAll(alone)].map((found) =>
                                      drawn.slice(Math.max(0, found.index - 40), found.index + 40),
                                  ),
                              ),
                          ],
            }).toStrictEqual({ missing: [], unnamed: [] });
        },
    );
});
