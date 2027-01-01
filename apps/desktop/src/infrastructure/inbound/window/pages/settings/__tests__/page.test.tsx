import { button, component, content, focused, heading, testId } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Permission } from '../../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../../application/fleet/read.ts';
import type { Reached, Shell } from '../../../../../../application/gateway/shell.ts';
import { fixture, flat, hosted, NOW } from '../../journal/__tests__/hosted.tsx';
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

// value: why the engine says Spwn asks Local Network, and where System Settings holds it.
const REASON = 'reaches the VMs it runs on this Mac and your Macs nearby.';
const PANE = 'under Privacy & Security, Local Network.';

// value: the fleet whose permissions are the engine's one row of Local Network, which no one reads.
function unreadNetwork(): Fleet {
    return {
        ...fixture('drawn'),
        permissions: (heard) => {
            heard({
                at: NOW,
                kept: false,
                kind: 'read',
                value: [
                    {
                        name: 'Local Network',
                        reason: `Spwn ${REASON}`,
                        required: true,
                        state: 'not-read',
                    },
                ],
            });
            return () => undefined;
        },
    };
}

// value: the shell of Spwn Next whose last ask of Local Network found `last`, and whose next ones find `finds` in turn;
// value: it remembers each ask and each opening of the pane.
function asker(
    first: Reached,
    finds: readonly Reached[],
): { readonly pressed: string[]; readonly shell: Shell } {
    const left = [...finds];
    const pressed: string[] = [];
    let last = first;
    return {
        pressed,
        shell: {
            ...shellOf(undefined),
            app: 'Spwn Next',
            network: {
                last: () => last,
                open: () => {
                    pressed.push('open');
                },
                reach: async () => {
                    pressed.push('ask');
                    last = left.shift() ?? 'unread';
                    return await Promise.resolve(last);
                },
            },
        },
    };
}

describe('page', () => {
    test('says its switches and the permissions with their state, and no row that names nothing', async () => {
        // Given - the Settings page of the demo
        const result = await component.render(hosted(module, '#/settings'), async (visitor) => {
            await visitor.see(focused(heading('Settings')));
        });

        // Then - each switch is on, the permissions say Allowed or Not asked, and no loose sentence stands among them
        const text = flat(result.content.text);
        expect(text).toContain(
            'Local network Needed to reach the machines of this device. Allowed',
        );
        expect(text).toContain('Full disk access Not needed. Not asked');
        expect(text).not.toContain('Scheduled rules');
        expect(states(result.html.text)).toStrictEqual([true, true, true, true]);
        expect(text).toContain('Notices Something needs you A long action ends macOS permissions');
    });

    test('a switch flips on a press and says so to a screen reader', async () => {
        // Given - the page, a switch pressed
        const result = await component.render(hosted(module, '#/settings'), async (visitor) => {
            // testId: a switch has the role `switch`, which the visitor does not name
            await visitor.click(testId('switch-login'));
        });

        // Then - the login switch is off
        expect(states(result.html.text)).toStrictEqual([false, true, true, true]);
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
                await visitor.click(testId('switch-login'));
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
                await visitor.click(testId('switch-login'));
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

    test('the version row says the version of the app its process names, before the engine', async () => {
        // Given - the page in Spwn Next 1.0.0-beta.6
        const shell: Shell = { ...shellOf(undefined), app: 'Spwn Next', version: '1.0.0-beta.6' };
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.see(heading('Settings'));
            },
        );

        // Then - the app is named with its version
        expect(flat(result.content.text)).toContain(
            'Spwn Next 1.0.0-beta.6 Engine ready 1.0.0-beta.5',
        );
    });

    test('a Mac with no Touch ID sensor says No sensor, never that a grant is missing', async () => {
        // Given - the engine saying Touch ID is missing, on a Mac macOS says has no sensor
        const fleet: Fleet = {
            ...fixture('drawn'),
            permissions: (heard) => {
                heard({
                    at: NOW,
                    kept: false,
                    kind: 'read',
                    value: [
                        {
                            name: 'Touch ID',
                            reason: 'Touch ID confirms each password or key that leaves this Mac.',
                            required: false,
                            state: 'missing',
                        },
                    ],
                });
                return () => undefined;
            },
        };
        const result = await component.render(
            hosted(module, '#/settings', {
                fleet,
                shell: shellOf(
                    async () => await Promise.resolve({ login: 'granted', state: 'switched' }),
                ),
            }),
            async (visitor) => {
                await visitor.see(content('No sensor'));
            },
        );

        // Then - the row says the Mac has no sensor
        expect(flat(result.content.text)).toContain(
            'Touch ID No Touch ID sensor is connected to this Mac, so there is nothing to allow. No sensor',
        );
        expect(result.content.text).not.toContain('Missing');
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

        // Then - each switch is mixed, linked to an explanation and disabled
        const switches = [...result.html.text.matchAll(/<button[^>]*role="switch"[^>]*>/gu)].map(
            (one) => ({
                mixed: one[0].includes('aria-checked="mixed"'),
                disabled: one[0].includes('aria-disabled="true"'),
                described: one[0].includes('aria-describedby'),
            }),
        );
        expect(switches).toStrictEqual(
            Array.from({ length: 4 }, () => ({ disabled: true, mixed: true, described: true })),
        );
        expect(result.content.text.match(/Only the Spwn app can change it\./gu)).toHaveLength(4);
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
        expect(first?.[0]).toContain('aria-describedby');
    });

    test('the row of Local Network asks by the shell, says what macOS answered, and offers System Settings once an ask is held', async () => {
        // Given - Local Network read by no one, and a macOS that holds the first ask, refuses the second, allows the third
        const { pressed, shell } = asker('untried', [
            'not-yet',
            'refused-or-unreachable',
            'allowed',
        ]);
        const before: string[] = [];
        const result = await component.render(
            hosted(module, '#/settings', { fleet: unreadNetwork(), shell }),
            async (visitor) => {
                await visitor.see(content(`Spwn Next ${REASON}`));
                before.push(...pressed);
                await visitor.click(button('Ask'));
                await visitor.see(content('Not allowed yet'));
                await visitor.see(content('Choose Allow in the prompt of macOS, then try again.'));
                await visitor.click(button('Open Privacy & Security'));
                await visitor.click(button('Try again'));
                await visitor.see(content(`Turn Spwn Next on in System Settings, ${PANE}`));
                await visitor.click(button('Try again'));
                await visitor.see(content('Allowed'));
            },
        );

        // Then - nothing asked before the press; each press asked by the shell's one call; allowed, nothing more is offered
        expect(before).toStrictEqual([]);
        expect(pressed).toStrictEqual(['ask', 'open', 'ask', 'ask']);
        expect(flat(result.content.text)).toContain(`Local Network Spwn Next ${REASON} Allowed`);
        expect(result.html.text).not.toContain('Try again');
    });

    test('a Settings opened after an ask was held asks again by the same call, with no press, and no process offers no ask', async () => {
        // Given - a shell whose ask of this launch was held and which macOS has let through since; and no process at all
        const { pressed, shell } = asker('refused-or-unreachable', ['allowed']);
        const again = await component.render(
            hosted(module, '#/settings', { fleet: unreadNetwork(), shell }),
            async (visitor) => {
                await visitor.see(content('Allowed'));
            },
        );
        const none = await component.render(
            hosted(module, '#/settings', { fleet: unreadNetwork() }),
            async (visitor) => {
                await visitor.see(content('Not read'));
            },
        );

        // Then - one ask, by the page, and the row says Allowed; with no process, the engine's word and no button
        expect(pressed).toStrictEqual(['ask']);
        expect(flat(again.content.text)).toContain(`Local Network Spwn Next ${REASON} Allowed`);
        expect(none.html.text).not.toContain('>Ask<');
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
                await visitor.see(content('As of 09:30'));
            },
        );

        // Then - each said its own words
        expect(first.content.text).toContain('The engine does not answer.');
        expect(second.content.text).toContain('As of 09:30');
    });
});
