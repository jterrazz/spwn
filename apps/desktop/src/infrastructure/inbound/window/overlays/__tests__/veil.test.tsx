import { button, component, content } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { usePage } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { Overlaid } from '../overlaid.tsx';
import { copying, fleetOf, NOW } from './world.ts';

const VALUE = `ghp_${'a1$b'.repeat(9)}`;
const EXACT = String.raw`spwn-next settings set endpoint "ghp_${String.raw`a1\$b`.repeat(9)}" --all`;
const DOTS = 'spwn-next settings set endpoint "••••••" --all';

// value: a page that asks to set a value, in the window's words or in the question the engine answered.
function asking(question: string | undefined): PageModule {
    function Asking(): ReactElement {
        const { ask } = usePage();
        const act = actOf(
            {
                inputs: { name: 'endpoint', value: VALUE },
                level: { kind: 'all' },
                name: 'settings.set',
            },
            { devices: [], library: [], now: NOW, operations: [] },
            () => true,
        );
        return (
            <button
                onClick={() => {
                    void ask(question === undefined ? act : { ...act, body: question });
                }}
                type="button"
            >
                Ask
            </button>
        );
    }
    return { Page: Asking, routes: ['machines'] };
}

const sheet = (): string => document.querySelector('[role="alertdialog"]')?.textContent ?? '';

describe('veil', () => {
    test.each([
        ["the window's words", undefined],
        ["the engine's question", `endpoint=${VALUE}: this reaches 3 machines`],
        ["the engine's question, quoted", `Set endpoint to ${JSON.stringify(VALUE)}?`],
    ])('a secret is veiled in %s and copied exact, until its owner looks', async (_, question) => {
        // Given - a set of a value nobody should read over a shoulder
        globalThis.history.replaceState(null, '', '#/machines');
        const written: string[] = [];
        let [veiled, looked, again] = ['', '', ''];

        // When - it is copied as drawn, looked at, then hidden again
        const result = await copying(
            written,
            true,
            async () =>
                await component.render(
                    <Overlaid
                        clock={() => NOW}
                        fleet={fleetOf()}
                        pages={[asking(question)]}
                        tabs={[]}
                    />,
                    async (visitor) => {
                        await visitor.click(button('Ask'));
                        await visitor.click(button('Copy the command'));
                        await visitor.see(content('Copied, with the hidden value'));
                        veiled = sheet();
                        await visitor.click(button('Show'));
                        looked = sheet();
                        await visitor.click(button('Hide'));
                        again = sheet();
                    },
                ),
        );

        // Then - the value is on the screen only while it is looked at, and the clipboard holds the exact line
        expect([veiled.includes(DOTS), veiled.includes('ghp_'), again === veiled]).toStrictEqual([
            true,
            false,
            true,
        ]);
        expect(veiled).toContain('Copy takes the exact command.');
        expect([looked.includes(EXACT), looked.includes(VALUE)]).toStrictEqual([true, true]);
        expect(written).toStrictEqual([EXACT]);
        expect(result.html.text).not.toContain('ghp_');
    });
});
