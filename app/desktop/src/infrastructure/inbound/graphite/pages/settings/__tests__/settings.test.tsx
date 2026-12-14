import { button, component, content, focused, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Shell } from '../../../../../../application/gateway/shell.ts';
import { hosted } from '../../journal/__tests__/hosted.tsx';
import { module } from '../page.tsx';

function shellOf(login: Shell['login']): Shell {
    return {
        allow: () => undefined,
        app: 'Spwn',
        drawn: () => undefined,
        keep: () => undefined,
        kept: () => undefined,
        ...(login === undefined ? {} : { login }),
        system: 'macos',
    };
}

describe('settings', () => {
    test('says the four switches, the permissions with their state, the version and the sentence, never a switch for it', async () => {
        // Given - the Settings page of the demo
        const result = await component.render(hosted(module, '#/settings'), async (visitor) => {
            await visitor.see(focused(heading('settings')));
        });

        // Then - each switch is on, the permissions say Allowed or Not asked, the confirmation is a sentence
        const text = result.content.text;
        expect(text).toContain('Open at login');
        expect(text).toContain('Tell me when something needs me');
        expect(text).toContain('Local networkNeeded to reach the machines of this device.Allowed');
        expect(text).toContain('Full disk accessNot needed: Spwn never reads your own files.Not asked');
        expect(text).toContain('Spwn asks before every action and never changes a setting by itself.');
        expect(result.html.text.match(/role="switch"/gu)).toHaveLength(4);
        expect(result.html.text.match(/aria-checked="true"/gu)).toHaveLength(4);
        expect(result.errors.text).toBe('');
    });

    test('a switch flips on a press and says so to a screen reader', async () => {
        // Given - the page, a switch pressed
        const result = await component.render(hosted(module, '#/settings'), async (visitor) => {
            await visitor.click(button('Show in the menu bar'));
        });

        // Then - exactly one of the four is off
        expect(result.html.text.match(/aria-checked="false"/gu)).toHaveLength(1);
    });

    test('Open at login goes through the shell, and what macOS then holds is what the switch says', async () => {
        // Given - a shell whose login item stays off when asked on, as macOS may refuse
        const asked: boolean[] = [];
        const shell = shellOf((on) => {
            asked.push(on);
            return Promise.resolve({ login: 'denied', state: 'switched' });
        });
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.click(button('Open at login'));
            },
        );

        // Then - the shell was asked to turn it off, and the switch follows macOS
        expect(asked).toStrictEqual([false]);
        expect(result.html.text.match(/aria-checked="false"/gu)).toHaveLength(1);
    });

    test('a login the process refuses is said in its own words, and the switch stays where it was', async () => {
        // Given - a shell that refuses
        const shell = shellOf(() => Promise.resolve({ state: 'refused', why: 'macOS said no' }));
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.click(button('Open at login'));
                await visitor.see(content('macOS said no'));
            },
        );

        // Then - every switch is still on
        expect(result.html.text.match(/aria-checked="true"/gu)).toHaveLength(4);
    });

    test('the version row says the engine its own word and version, never a claim of being up to date', async () => {
        // Given - the page on the fixture, whose engine runs 1.0.0-beta.5
        const result = await component.render(hosted(module, '#/settings'), async (visitor) => {
            await visitor.see(heading('settings'));
        });

        // Then - the row names the engine's state and its version, and no update check is claimed
        expect(result.content.text).toContain('SpwnEngine ready1.0.0-beta.5');
        expect(result.content.text).not.toContain('Up to date');
    });
});
