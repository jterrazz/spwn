import { component, heading } from '@jterrazz/test';

import {
    clock,
    FLEET,
    holding,
    lined,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { drifting } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { Overlaid } from '../../../overlays/overlaid.tsx';
import { module as page } from '../../../pages/machine/page.tsx';
import { module } from '../tab.tsx';

type Visitor = Parameters<NonNullable<Parameters<typeof component.render>[1]>>[0];
type World = ReturnType<Parameters<typeof drifting>[1]>;
type Said = Partial<Omit<World, 'machines'>> & { readonly at?: string };

export const RAN = {
    actor: 'you',
    at: '2026-12-13T09:00:00Z',
    call: 'machinefile.apply',
    outcome: 'done',
    part: 'whole',
    target: 'development-linux',
    took: 120_000,
};

// value: the page of a machine on its Machinefile tab, in the whole window, from answers of an engine.
export async function opened(
    { at = 'm1', ...world }: Said,
    look: (visitor: Visitor) => Promise<void> = async () => undefined,
) {
    globalThis.history.replaceState(null, '', `#/machine/${at}/machinefile`);
    const engine = holding();
    const { machines } = FLEET;
    const transport = lined(
        drifting(engine.transport, () => ({ machines, rows: [], steps: [], ...world })),
    );
    const timer = clock();
    const fleet = engineFleet({ timer, transport });
    let text = '';
    await component.render(
        <Overlaid
            clock={() => timer.now?.().getTime() ?? 0}
            fleet={fleet}
            pages={[page]}
            tabs={[module]}
        />,
        async (visitor) => {
            await visitor.see(heading(at === 'm1' ? 'development-linux' : 'tmp-bench4'));
            await look(visitor);
            text = document.body.textContent ?? '';
        },
    );
    return { engine, text };
}
