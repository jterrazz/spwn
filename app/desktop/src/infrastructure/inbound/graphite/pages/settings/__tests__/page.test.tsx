import { component, content, focused, heading, testId } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Permission } from '../../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../../application/fleet/read.ts';
import type { Shell } from '../../../../../../application/gateway/shell.ts';
import { fixture, flat, hosted } from '../../journal/__tests__/hosted.tsx';
import { module } from '../page.tsx';

// value: each switch of the page, in order, true when it says it is on.
const states = (html: string): boolean[] =>
    [...html.matchAll(/<button[^>]*role="switch"[^>]*>/gu)].map((one) =>
        one[0].includes('aria-checked="true"'),
    );

function shellOf(login: Shell['login']): Shell {
    return {
        allow: () => undefined,
        app: 'Spwn',
        drawn: () => undefined,
        keep: () => undefined,
        kept: () => undefined,
        ...(login === undefined
            ? {}
            : {
                  login,
                  permissions: async () =>
                      await Promise.resolve({
                          login: 'granted',
                          notifications: 'granted',
                          'touch-id': 'unavailable',
                      }),
              }),
        system: 'macos',
    };
}

describe('page', () => {
    test('says the four switches, the permissions with their state, the version and the sentence, never a switch for it', async () => {
        // Given - the Settings page of the demo
        const result = await component.render(hosted(module, '#/settings'), async (visitor) => {
            await visitor.see(focused(heading('Settings')));
        });

        // Then - each switch is on, the permissions say Allowed or Not asked, the confirmation is a sentence
        const text = flat(result.content.text);
        expect(text).toContain(
            'Local network Needed to reach the machines of this device. Allowed',
        );
        expect(text).toContain(
            'Full disk access Not needed: Spwn never reads your own files. Not asked',
        );
        expect(text).toContain(
            'Spwn asks before every action and never changes a setting by itself.',
        );
        expect(states(result.html.text)).toStrictEqual([true, true, true, true]);
    });

    test('a switch flips on a press and says so to a screen reader', async () => {
        // Given - the page, a switch pressed
        const result = await component.render(hosted(module, '#/settings'), async (visitor) => {
            // testId: a switch has the role `switch`, which the visitor does not name
            await visitor.click(testId('switch-1'));
        });

        // Then - exactly one of the four is off
        expect(states(result.html.text)).toStrictEqual([true, false, true, true]);
    });

    test('open at login goes through the shell, and what macOS then holds is what the switch says', async () => {
        // Given - a shell whose login item stays off when asked on, as macOS may refuse
        const asked: boolean[] = [];
        const shell = shellOf(async (on) => {
            asked.push(on);
            return await Promise.resolve({ login: 'denied', state: 'switched' });
        });
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.see(heading('Settings'));
                // testId: a switch has the role `switch`, which the visitor does not name
                await visitor.click(testId('switch-0'));
            },
        );

        // Then - the shell was asked to turn it off, and the switch follows macOS
        expect(asked).toStrictEqual([false]);
        expect(states(result.html.text)).toStrictEqual([false, true, true, true]);
    });

    test('a login the process refuses is said in its own words, and the switch stays where it was', async () => {
        // Given - a shell that refuses
        const shell = shellOf(
            async () => await Promise.resolve({ state: 'refused', why: 'macOS said no' }),
        );
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.see(heading('Settings'));
                // testId: a switch has the role `switch`, which the visitor does not name
                await visitor.click(testId('switch-0'));
                await visitor.see(content('macOS said no'));
            },
        );

        // Then - every switch is still on
        expect(states(result.html.text)).toStrictEqual([true, true, true, true]);
    });

    test('the version row says the engine its own word and version, never a claim of being up to date', async () => {
        // Given - the page on the fixture, whose engine runs 1.0.0-beta.5
        const result = await component.render(hosted(module, '#/settings'), async (visitor) => {
            await visitor.see(heading('Settings'));
        });

        // Then - the row names the engine's state and its version, and no update check is claimed
        expect(flat(result.content.text)).toContain('Spwn Engine ready 1.0.0-beta.5');
        expect(result.content.text).not.toContain('Up to date');
    });

    test('on the engine source no app switch claims a state: each is mixed and disabled', async () => {
        // Given - the fleet as the engine answers it, no shell holding a login item
        const engine = { ...fixture('unserved'), source: 'engine' } as const;
        const result = await component.render(
            hosted(module, '#/settings', { fleet: engine }),
            async (visitor) => {
                await visitor.see(heading('Settings'));
            },
        );

        // Then - each switch is mixed, marked unmeasured and disabled
        const switches = [...result.html.text.matchAll(/<button[^>]*role="switch"[^>]*>/gu)].map(
            (one) => ({
                mixed: one[0].includes('aria-checked="mixed"'),
                disabled: one[0].includes('aria-disabled="true"'),
                unmeasured: one[0].includes('data-unmeasured') && !one[0].includes('data-unbuilt'),
            }),
        );
        expect(switches).toStrictEqual(
            Array.from({ length: 4 }, () => ({ disabled: true, mixed: true, unmeasured: true })),
        );
    });

    test("open at login is unmeasured until the shell's permissions answer", async () => {
        // Given - a shell holding the login item whose permissions never answer
        const pending: ((answer: never) => void)[] = [];
        const shell: Shell = {
            ...shellOf(async () => await Promise.resolve({ login: 'granted', state: 'switched' })),
            permissions: async () =>
                await new Promise<never>((resolve) => {
                    pending.push(resolve);
                }),
        };
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.see(heading('Settings'));
            },
        );

        // Then - the first switch is mixed and unmeasured
        const [first] = [...result.html.text.matchAll(/<button[^>]*role="switch"[^>]*>/gu)];
        expect(first?.[0]).toContain('aria-checked="mixed"');
        expect(first?.[0]).toContain('data-unmeasured');
    });

    test("permissions never read say the engine's sentence, and a kept read says when it was read", async () => {
        // Given - permissions unread, then kept from a read at 09:30
        const unread = {
            ...fixture('drawn'),
            permissions: (heard: (read: Read<readonly Permission[]>) => void) => {
                heard({ kind: 'unread', said: 'The engine does not answer.' });
                return () => undefined;
            },
        };
        const kept = {
            ...fixture('drawn'),
            permissions: (heard: (read: Read<readonly Permission[]>) => void) => {
                heard({
                    at: Date.parse('2026-12-13T09:30:00Z'),
                    kept: true,
                    kind: 'read',
                    value: [],
                });
                return () => undefined;
            },
        };
        const first = await component.render(
            hosted(module, '#/settings', { fleet: unread }),
            async (visitor) => {
                await visitor.see(content('The engine does not answer.'));
            },
        );
        const second = await component.render(
            hosted(module, '#/settings', { fleet: kept }),
            async (visitor) => {
                await visitor.see(content('as of 09:30'));
            },
        );

        // Then - each said its own words
        expect(first.content.text).toContain('The engine does not answer.');
        expect(second.content.text).toContain('as of 09:30');
    });
});
