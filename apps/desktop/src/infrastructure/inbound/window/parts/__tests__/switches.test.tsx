import { component, content, heading, testId } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Hypervisor } from '../../../../../application/fleet/model.ts';
import type {
    Choices,
    Chosen,
    Granted,
    Granting,
    Shell,
} from '../../../../../application/gateway/shell.ts';
import { fixture, flat, hosted, NOW } from '../../pages/journal/__tests__/hosted.tsx';
import { module } from '../../pages/settings/page.tsx';

// value: each switch of the page, in order, true when it says it is on.
const states = (html: string): boolean[] =>
    [...html.matchAll(/<button[^>]*role="switch"[^>]*>/gu)].map((one) =>
        one[0].includes('aria-checked="true"'),
    );

const shellOf = (choices: Choices): Shell => ({
    allow: () => undefined,
    app: 'Spwn',
    choices,
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
});

// value: the store of a process whose choices read `kept`, and which keeps a press unless it is `deaf`.
function storeOf(
    kept: Chosen,
    deaf = false,
): { readonly choices: Choices; readonly set: string[] } {
    let held = kept;
    const set: string[] = [];
    return {
        choices: {
            choose: async (choice, on) => {
                set.push(`${choice} ${on ? 'on' : 'off'}`);
                held = deaf ? held : { ...held, [choice]: on };
                return await Promise.resolve(held);
            },
            read: async () => await Promise.resolve(held),
        },
        set,
    };
}

// value: a store that never answers, and one that answers nothing that can be read.
const pending = async (): Promise<never> => {
    const { promise } = Promise.withResolvers<never>();
    return await promise;
};
const unreadable = async (): Promise<undefined> => {
    await Promise.resolve();
    return undefined;
};

// value: what macOS says while Open at login is on.
const GRANTED: Granted = { login: 'granted', notifications: 'granted', 'touch-id': 'unavailable' };

// value: the shell whose login item macOS says in the word `login` answers at each read.
const loginOf = (choices: Choices, login: () => Granting): Shell => ({
    ...shellOf(choices),
    login: async () => await Promise.resolve({ login: 'granted', state: 'switched' }),
    permissions: async () =>
        await Promise.resolve({
            login: login(),
            notifications: 'granted',
            'touch-id': 'unavailable',
        }),
});

function hypervised(shown: Hypervisor): Fleet {
    return {
        ...fixture('drawn'),
        hypervisor: (heard) => {
            heard({ at: NOW, kept: false, kind: 'read', value: shown });
            return () => undefined;
        },
    };
}

describe('switches', () => {
    test('the menu bar icon and each notice say what the process keeps, and a press goes to it alone', async () => {
        // Given - the engine source, and a process that keeps the long actions off
        const { choices, set } = storeOf({ 'act-ended': false, 'menu-bar': true, need: true });
        const engine = { ...fixture('drawn'), source: 'engine' } as const;
        const shell: Shell = shellOf(choices);
        const before: boolean[][] = [];
        const result = await component.render(
            hosted(module, '#/settings', { fleet: engine, shell }),
            async (visitor) => {
                await visitor.see(heading('Notices'));
                before.push(states(document.body.innerHTML));
                // testId: a switch has the role `switch`, which the visitor does not name
                await visitor.click(testId('switch-menu-bar'));
                // testId: a switch has the role `switch`, which the visitor does not name
                await visitor.click(testId('switch-act-ended'));
            },
        );

        // Then - what was kept was drawn, then each press was kept and drawn; the login no process holds stays unmeasured
        expect(before).toStrictEqual([[false, true, true, false]]);
        expect(set).toStrictEqual(['menu-bar off', 'act-ended on']);
        expect(states(result.html.text)).toStrictEqual([false, false, true, true]);
    });

    test('a choice the process does not keep is said, and its switch stays where it was', async () => {
        // Given - a process that keeps nothing it is asked
        const { choices } = storeOf({ 'act-ended': true, 'menu-bar': true, need: true }, true);
        const shell: Shell = shellOf(choices);
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.see(heading('Notices'));
                // testId: a switch has the role `switch`, which the visitor does not name
                await visitor.click(testId('switch-need'));
                await visitor.see(content('This choice was not kept. Try again.'));
            },
        );

        // Then - the switch is still on
        expect(states(result.html.text)).toStrictEqual([true, true, true, true]);
    });

    test.each([
        [{ name: 'Tart', trust: 'trusted', version: '2.42.0' }, 'Tart 2.42.0 Trusted'],
        [
            { name: 'Tart', trust: 'untrusted' },
            "Tart Machines cannot run. Move the tart folder out of Spwn's data folder, then ask again. Not trusted",
        ],
        [
            { name: 'Tart', trust: 'not-placed' },
            'Tart Spwn places it when a machine needs it, once any running machine stops. Not placed yet',
        ],
        [{ name: 'Tart', trust: 'not-read' }, 'Tart Not read'],
    ])('the hypervisor is said with its version and its trust: %o', async (shown, said) => {
        // Given - the hypervisor as the engine read it
        const result = await component.render(
            hosted(module, '#/settings', { fleet: hypervised(shown) }),
            async (visitor) => {
                await visitor.see(heading('Version'));
            },
        );

        // Then - its row says it, and a red dot only for a copy the engine refuses
        expect(flat(result.content.text)).toContain(said);
        expect(result.html.text.includes('data-tone="bad"')).toBe(shown.trust === 'untrusted');
    });

    test.each([
        ['being read', pending, 'Reading its state.'],
        ['not readable', unreadable, 'Its state could not be read. Open Settings again.'],
    ])('a switch whose store is %s says so', async (_, read, why) => {
        // Given - a process whose login item and choices are in that state
        const shell: Shell = {
            ...shellOf({ choose: read, read }),
            login: async () => await Promise.resolve({ login: 'granted', state: 'switched' }),
            permissions: read,
        };
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.see(heading('Version'));
            },
        );

        // Then - each of the four rows says why
        const text = flat(result.content.text);
        const titles = [
            'Open at login',
            'Menu bar icon',
            'Something needs you',
            'A long action ends',
        ];
        expect(titles.filter((title) => text.includes(`${title} ${why}`))).toStrictEqual(titles);
    });

    test('a login item macOS says nothing of is not said off', async () => {
        // Given - a process macOS gave no read of the login item
        const { choices } = storeOf({ 'act-ended': true, 'menu-bar': true, need: true });
        const result = await component.render(
            hosted(module, '#/settings', { shell: loginOf(choices, () => 'unread') }),
            async (visitor) => {
                await visitor.see(content('Its state could not be read. Open Settings again.'));
            },
        );

        // Then - its switch is mixed
        const [login] = [...result.html.text.matchAll(/<button[^>]*role="switch"[^>]*>/gu)];
        expect(login?.[0]).toContain('aria-checked="mixed"');
    });

    test('open at login is read again each time the window comes back to the front', async () => {
        // Given - a login item on, then one macOS says nothing of, then one turned off while the page stays open
        const { choices } = storeOf({ 'act-ended': true, 'menu-bar': true, need: true });
        let login: Granting = 'granted';
        const back: (() => void)[] = [];
        const before: boolean[][] = [];
        const shell: Shell = {
            ...loginOf(choices, () => login),
            focused: (heard) => {
                back.push(heard);
                return () => undefined;
            },
        };
        const returned = (next: Granting): void => {
            login = next;
            for (const heard of back) {
                heard();
            }
        };
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.see(content('Starts without a window.'));
                before.push(states(document.body.innerHTML));
                returned('unread');
                await visitor.see(content('Its state could not be read. Open Settings again.'));
                returned('denied');
                await visitor.see(content('Starts without a window.'));
            },
        );

        // Then - the switch follows macOS with no press
        expect(before).toStrictEqual([[true, true, true, true]]);
        expect(states(result.html.text)).toStrictEqual([false, true, true, true]);
    });

    test('a read answered after a press never overwrites what the press found', async () => {
        // Given - a login item on, a read begun as the window comes back that answers only when told to, and choices kept by no one
        const { choices } = storeOf({ 'act-ended': true, 'menu-bar': true, need: true }, true);
        const late: ((granted: Granted) => void)[] = [];
        const back: (() => void)[] = [];
        let begun = false;
        const shell: Shell = {
            ...loginOf(choices, () => 'granted'),
            focused: (heard) => {
                back.push(heard);
                return () => undefined;
            },
            login: async () => await Promise.resolve({ login: 'denied', state: 'switched' }),
            permissions: async () =>
                begun
                    ? await new Promise<Granted>((resolve) => {
                          late.push(resolve);
                      })
                    : await Promise.resolve(GRANTED),
        };
        const result = await component.render(
            hosted(module, '#/settings', { shell }),
            async (visitor) => {
                await visitor.see(content('Starts without a window.'));
                begun = true;
                for (const heard of back) {
                    heard();
                }
                // testId: a switch has the role `switch`, which the visitor does not name
                await visitor.click(testId('switch-login'));
                for (const answer of late) {
                    answer(GRANTED);
                }
                // testId: a switch has the role `switch`, which the visitor does not name
                await visitor.click(testId('switch-need'));
                await visitor.see(content('This choice was not kept. Try again.'));
            },
        );

        // Then - the read had begun, and the switch says what the press found
        expect(late.length).toBeGreaterThan(0);
        expect(states(result.html.text)).toStrictEqual([false, true, true, true]);
    });
});
