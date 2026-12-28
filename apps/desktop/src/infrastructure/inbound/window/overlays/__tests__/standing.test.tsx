import { button, component, content, focused } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { useState } from 'react';
import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { usePage } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { Overlaid } from '../overlaid.tsx';
import { STANDS } from '../standing.ts';
import { aroundIn, fleetOf, heldPresses, NOW, stood } from './world.ts';

const STOP: Call = { inputs: { names: ['domekitchen-linux'] }, name: 'machines.stop' };
const CANCEL: Call = { inputs: { id: 'operation-1' }, name: 'operations.cancel' };

function asking(call: Call): ReactElement {
    globalThis.history.replaceState(null, '', '#/machines');
    const fleet = fleetOf();
    const { view } = aroundIn(fleet);
    function Asking(): ReactElement {
        const { ask, begin } = usePage();
        const [said, setSaid] = useState('nothing answered');
        const open = async (): Promise<void> => {
            const answer = await ask(actOf(call, view, fleet.built));
            setSaid(answer === undefined ? 'cancelled' : `answered ${answer.kind}`);
        };
        return (
            <>
                <h1>Machines</h1>
                <p>{said}</p>
                <button
                    onClick={() => {
                        begin(open);
                    }}
                    type="button"
                >
                    Open
                </button>
            </>
        );
    }
    const pages: readonly PageModule[] = [{ Page: Asking, routes: ['machines'] }];
    return <Overlaid clock={() => NOW} fleet={fleet} pages={pages} tabs={[]} />;
}

// value: a Return heard by the sheet when no control of it holds the focus; whether the sheet is still open once it was
// value: heard and the page drawn after it.
async function returned(repeat = false): Promise<boolean> {
    document.body.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat }),
    );
    await stood();
    return document.querySelector('#ovl [role=alertdialog]') !== null;
}

describe('standing', () => {
    test('a stop is not answered by the Return that opened it, kept down or pressed twice', async () => {
        // Given - the question of a stop
        const open: boolean[] = [];
        using presses = heldPresses();
        const result = await component.render(asking(STOP), async (visitor) => {
            await visitor.click(button('Open'));
            await visitor.see(focused(button('Stop')));

            // When - Return is pressed at once, on its verb and beside it, then just before the sheet has stood
            await visitor.press('Enter');
            open.push(await returned());
            presses.advance(STANDS - 1);
            open.push(await returned());

            // When - it repeats once the sheet has stood
            presses.advance(1);
            open.push(await returned(true));
            await visitor.see(content('nothing answered'));

            // When - it is pressed anew
            await returned();
            await visitor.see(content('answered yes'));
        });

        // Then - that one alone was the yes
        expect(open).toStrictEqual([true, true, true]);
        expect(result.html.text).toContain('answered yes');
    });

    test('a dangerous question with no name to type takes no Return as a yes', async () => {
        // Given - the end of an operation, its verb open and no key shown on it
        let isOpen = false;
        const result = await component.render(asking(CANCEL), async (visitor) => {
            await visitor.click(button('Open'));
            await visitor.see(button('Cancel operation'));
            await stood();

            // When - Return is pressed, the focus on none of its controls, then its verb
            isOpen = await returned();
            await visitor.see(content('nothing answered'));
            await visitor.click(button('Cancel operation'));
            await visitor.see(content('answered yes'));
        });

        // Then - the press of the verb alone was the yes
        expect(isOpen).toBe(true);
        expect(result.html.text).toContain('answered yes');
    });
});
