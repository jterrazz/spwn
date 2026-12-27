import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { Overlaid, useOverlays } from '../overlaid.tsx';
import { workstation } from './oneclick.ts';

function Page() {
    const overlays = useOverlays();
    return (
        <button
            onClick={(event) => {
                overlays.machinefile('lab-2', event.currentTarget);
            }}
            type="button"
        >
            Open
        </button>
    );
}

describe('change', () => {
    test('the file picked leaves with the mark the machine had when the sheet opened', async () => {
        // Given - the sheet of a guest set up earlier
        const { engine, fleet } = workstation('settled');
        globalThis.history.replaceState(null, '', '#/machines');
        await component.render(
            <Overlaid
                clock={() => 0}
                fleet={fleet}
                pages={[{ Page, routes: ['machines'] }]}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.click(button('Open', { exact: true }));
                await visitor.click(content('developer', { exact: false }));
                await visitor.click(button('Change and apply'));
                await visitor.see(button('Dismiss'));
            },
        );

        // Then - one call, the mark beside its yes
        expect(engine.of('machinefile.follow').map((one) => one.word)).toStrictEqual([
            { confirmed: true, seen: '0123456789abcdef', target: 'lab-2' },
        ]);
    });
});
