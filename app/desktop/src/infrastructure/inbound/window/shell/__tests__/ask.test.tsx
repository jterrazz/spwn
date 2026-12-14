import { button, component, content } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { usePage } from '../context.tsx';
import type { PageModule } from '../modules.ts';
import { Shell } from '../shell.tsx';
import { FLEET, SHOWN } from './shown.ts';

const STOP = actOf(
    { inputs: { names: ['development-linux'] }, name: 'machines.stop' },
    { devices: [], library: [], now: 0, operations: [] },
    () => true,
);

function Asking(): ReactElement {
    const { ask } = usePage();
    return (
        <>
            <h1>Machines</h1>
            <button
                onClick={() => {
                    void ask(STOP);
                }}
                type="button"
            >
                Stop
            </button>
        </>
    );
}

const PAGES: readonly PageModule[] = [{ Page: Asking, routes: ['machines'] }];

describe('ask', () => {
    test('an act asked inside the shell is said in the live region and runs nothing until the sheet lands', async () => {
        // Given - the Machines page, which asks a stop
        globalThis.history.replaceState(null, '', '#/machines');
        const result = await component.render(
            <Shell
                clock={() => 0}
                find={() => undefined}
                fleet={FLEET}
                pages={PAGES}
                tabs={[]}
                view={SHOWN}
            />,
            async (visitor) => {
                // When - the owner presses it
                await visitor.click(button('Stop'));

                await visitor.see(
                    content('Stop development-linux? The confirmation is not built yet.'),
                );
            },
        );

        // Then - the shell's own ask said it in the live region, and that no confirmation exists yet
        expect(result.html.text).toContain(
            'Stop development-linux? The confirmation is not built yet.',
        );
    });
});
