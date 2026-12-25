import { component, content, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import {
    changed,
    clock,
    holding,
    line,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { redrawnBy } from '../../../shell/__tests__/redrawn.ts';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

const TWENTY = Array.from({ length: 20 }, (_, at) => ({
    id: `m${String(at)}`,
    name: `m${String(at)}`,
    state: 'stopped',
}));
const started = TWENTY.map((one) => (one.id === 'm7' ? { ...one, state: 'running' } : one));

const PLACES = ['tr.go', 'button.child'].map((rows) => ({ name: '.nm, .lb', rows }));

describe('table', () => {
    test('one machine of twenty starts: its row alone is drawn, on the page and in the sidebar', async () => {
        // Given - the Machines page on twenty stopped machines, wired as the window is
        globalThis.history.replaceState(null, '', '#/machines');
        const engine = holding();
        const fleet = engineFleet({ timer: clock(), transport: engine.transport });
        const drawn: (readonly string[])[] = [];
        const all: number[] = [];
        const tells = async (machines: typeof TWENTY): Promise<void> => {
            const places = await redrawnBy(PLACES, async () => {
                await changed(engine, 'machines.list', { answer: { machines } });
            });
            all.push(...places.map(({ held }) => held));
            drawn.push(...places.map((one) => one.drawn));
        };
        await component.render(
            <Overlaying>
                <Composed
                    clock={() => 7}
                    find={() => undefined}
                    fleet={fleet}
                    pages={[module]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                engine.of('machines.list')[0]?.tell(line({ answer: { machines: TWENTY } }));
                engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
                await visitor.see(heading('Machines'));
                await visitor.see(content('21 machines'));
                await tells(started);
                await tells(started);
            },
        );

        // Then - one row in each place for one change, and none for a list that says the same
        expect(all).toStrictEqual([21, 20, 21, 20]);
        expect(drawn).toStrictEqual([['m7'], ['m7'], [], []]);
    });
});
