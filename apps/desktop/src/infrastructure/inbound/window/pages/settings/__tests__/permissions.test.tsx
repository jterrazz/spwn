import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Known, Shell } from '../../../../../../application/gateway/shell.ts';
import { fixture, flat, hosted, NOW } from '../../journal/__tests__/hosted.tsx';
import { module } from '../page.tsx';

// value: a fleet whose engine says one permission in one state, and the acts it was asked with their inputs.
function saying(name: string, state: string): { readonly asked: string[]; readonly fleet: Fleet } {
    const asked: string[] = [];
    const drawn = fixture('drawn');
    return {
        asked,
        fleet: {
            ...drawn,
            permissions: (heard) => {
                heard({
                    at: NOW,
                    kept: false,
                    kind: 'read',
                    value: [{ name, reason: 'Spwn says why.', required: false, state }],
                });
                return () => undefined;
            },
            run: async (act, ...rest) => {
                asked.push(`${act.name} ${JSON.stringify(act.inputs)}`);
                return await drawn.run(act, ...rest);
            },
        },
    };
}

// value: the shell of a process, and each press of its asks.
function pressing(network?: Known): { readonly pressed: string[]; readonly shell: Shell } {
    const pressed: string[] = [];
    let known = network;
    return {
        pressed,
        shell: {
            allow: () => undefined,
            app: 'Spwn',
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            network: {
                known: () => known,
                last: () => 'untried',
                open: () => {
                    pressed.push('open');
                },
                reach: async () => {
                    pressed.push('reach');
                    known = undefined;
                    return await Promise.resolve('allowed');
                },
            },
            notify: () => {
                pressed.push('notify');
            },
            notifyPane: () => {
                pressed.push('list');
            },
            system: 'macos',
        },
    };
}

describe('permissions', () => {
    test('notifications skipped in the Guide can be asked for again from their row', async () => {
        // Given - an engine told macOS never asked
        const { asked, fleet } = saying('Notifications', 'not-asked');
        const { pressed, shell } = pressing();

        // When - the row's Allow is pressed
        await component.render(hosted(module, '#/settings', { fleet, shell }), async (visitor) => {
            await visitor.see(content('Not asked'));
            await visitor.click(button('Allow'));
        });

        // Then - macOS is asked, and no pane is opened
        expect(pressed).toStrictEqual(['notify']);
        expect(asked).toStrictEqual([]);
    });

    test('notifications macOS refused lead to their own list, and an allowed one offers nothing', async () => {
        // Given - an engine told macOS refused, and one told it allowed
        const { asked, fleet } = saying('Notifications', 'missing');
        const { pressed, shell } = pressing();

        // When - the row's one button is pressed
        const refused = await component.render(
            hosted(module, '#/settings', { fleet, shell }),
            async (visitor) => {
                await visitor.see(content('Denied'));
                await visitor.click(button('Open System Settings'));
            },
        );
        const allowed = await component.render(
            hosted(module, '#/settings', {
                fleet: saying('Notifications', 'granted').fleet,
                shell,
            }),
            async (visitor) => {
                await visitor.see(content('Allowed'));
            },
        );

        // Then - the process opens the list of the notifications, and the engine is asked nothing it refuses
        expect(asked).toStrictEqual([]);
        expect(pressed).toStrictEqual(['list']);
        expect(flat(refused.content.text)).toContain(
            'Turn Spwn on in System Settings, under Notifications.',
        );
        expect(allowed.html.text).not.toContain('Open System Settings');
    });

    test('the row of Local Network says what an earlier launch found and when, asks nothing by itself, and checks again on a press', async () => {
        // Given - an update of a Spwn that was let through
        const { fleet } = saying('Local Network', 'not-read');
        const { pressed, shell } = pressing({ at: NOW, found: 'allowed' });
        const before: string[] = [];

        // When - the page opens, then Check again is pressed
        const result = await component.render(
            hosted(module, '#/settings', { fleet, shell }),
            async (visitor) => {
                await visitor.see(content('Allowed when last checked'));
                before.push(...pressed, flat(document.body.textContent));
                await visitor.click(button('Check again'));
                await visitor.see(content('Spwn says why.'));
            },
        );

        // Then - nothing was sent before the press, and the row then says what macOS holds now
        expect(before).toStrictEqual([
            expect.stringContaining('macOS gives no way to read it again'),
        ]);
        expect(pressed).toStrictEqual(['reach']);
        expect(flat(result.content.text)).not.toContain('last checked');
        expect(result.html.text).not.toContain('Not read');
    });

    test('a Local Network an earlier launch was refused leads to its pane first', async () => {
        // Given - a Spwn that was refused
        const { fleet } = saying('Local Network', 'not-read');
        const { pressed, shell } = pressing({ found: 'refused-or-unreachable' });

        // When - the first button is pressed
        const result = await component.render(
            hosted(module, '#/settings', { fleet, shell }),
            async (visitor) => {
                await visitor.see(content('Not allowed when last checked'));
                await visitor.click(button('Open Privacy & Security'));
            },
        );

        // Then - the pane opened, nothing was sent, and the words name the list to choose there
        expect(pressed).toStrictEqual(['open']);
        expect(flat(result.content.text)).toContain('under Privacy & Security, Local Network.');
        expect(flat(result.content.text)).toContain('Last checked in an earlier launch.');
    });
});
