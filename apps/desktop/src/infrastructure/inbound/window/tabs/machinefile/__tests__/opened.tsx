import { component, heading } from '@jterrazz/test';

import {
    clock,
    FLEET,
    holding,
    lined,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { drifting } from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../../outbound/engine/watched.ts';
import { Overlaid } from '../../../overlays/overlaid.tsx';
import { module as page } from '../../../pages/machine/page.tsx';
import { module } from '../tab.tsx';

// value: the name each machine of the fleet has on its page.
const HEADINGS: Readonly<Record<string, string>> = {
    m1: 'domekitchen-linux',
    'This Mac': 'Mac mini',
};

type Visitor = Parameters<NonNullable<Parameters<typeof component.render>[1]>>[0];
type World = ReturnType<Parameters<typeof drifting>[1]>;
type Said = Partial<Omit<World, 'machines'>> & {
    readonly at?: string;
    readonly built?: false;
};

export const RAN = {
    actor: 'you',
    at: '2026-12-13T09:00:00Z',
    call: 'machinefile.apply',
    outcome: 'done',
    part: 'whole',
    target: 'domekitchen-linux',
    took: 120_000,
};

// value: an engine that holds each call, and tells when the nth of one name was asked.
function telling() {
    const held = holding();
    const waits: { readonly call: string; readonly nth: number; readonly ring: () => void }[] = [];
    const arrived = (call: string, nth: number): boolean => held.of(call).length > nth;
    const transport = lined((call, input, tell, word) => {
        const close = held.transport(call, input, tell, word);
        for (const { ring } of waits.filter((one) => arrived(one.call, one.nth))) {
            ring();
        }
        return close;
    });
    const came = async (call: string, nth: number): Promise<void> => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        waits.push({
            call,
            nth,
            ring: () => {
                resolve(undefined);
            },
        });
        if (arrived(call, nth)) {
            resolve(undefined);
        }
        await promise;
    };
    return { ...held, came, transport };
}

// value: the page of a machine on its Machinefile tab, in the whole window, from answers of an engine.
// value: What the engine answers is read from `world` each time it is asked, so a test may change it.
export async function opened(
    world: Said,
    look: (
        visitor: Visitor,
        engine: Pick<ReturnType<typeof clock>, 'pass'> & ReturnType<typeof telling>,
    ) => Promise<void> = async () => undefined,
) {
    const { at = 'm1', built } = world;
    globalThis.history.replaceState(null, '', `#/machine/${encodeURIComponent(at)}/machinefile`);
    const timer = clock();
    const engine = { ...telling(), pass: timer.pass };
    // value: the engine names the device it runs on by this id.
    const machines = FLEET.machines.map((one) =>
        one.id === 'this-mac' ? { ...one, id: 'This Mac' } : one,
    );
    const transport = lined(
        drifting(engine.transport, () => ({ machines, rows: [], steps: [], ...world })),
    );
    const served = engineFleet({ acts: actsOf(), timer, transport });
    const fleet = built === undefined ? served : { ...served, built: () => built };
    let text = '';
    await component.render(
        <Overlaid
            clock={() => timer.now?.().getTime() ?? 0}
            fleet={fleet}
            pages={[page]}
            tabs={[module]}
        />,
        async (visitor) => {
            await visitor.see(heading(HEADINGS[at] ?? 'tmp-bench9'));
            await look(visitor, engine);
            text = document.body.textContent ?? '';
        },
    );
    return { engine, text };
}
