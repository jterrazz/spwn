import { component, content, heading, testId } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Hypervisor } from '../../../../../../application/fleet/model.ts';
import type { Choices, Chosen, Shell } from '../../../../../../application/gateway/shell.ts';
import { fixture, flat, hosted, NOW } from '../../journal/__tests__/hosted.tsx';
import { module } from '../page.tsx';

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
            'Tart Machines cannot run. Install Spwn again, then open it. Not trusted',
        ],
        [
            { name: 'Tart', trust: 'not-placed' },
            'Tart Machines cannot run. Install Spwn again, then open it. Missing',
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

        // Then - its row says it
        expect(flat(result.content.text)).toContain(said);
    });
});
