import { component, content } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import {
    changed,
    clock,
    FLEET,
    heard as follow,
    holding,
    line,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { WithEditor } from '../../overlays/__tests__/given.tsx';
import { module as library } from '../../pages/library/page.tsx';
import { module as overview } from '../../pages/overview/page.tsx';
import { redrawnBy } from '../../shell/__tests__/redrawn.ts';
import type { Place } from '../../shell/__tests__/redrawn.ts';
import { drawn, heard } from '../../tabs/extensions/__tests__/drawn.tsx';
import { module as ports } from '../../tabs/network/tab.tsx';

const at = (hash: string, fleet: Fleet): ReactElement => {
    globalThis.history.replaceState(null, '', hash);
    return <WithEditor clock={() => 7} fleet={fleet} pages={[library, overview]} tabs={[]} />;
};

const PORTS = [{ name: 'network', pages: [], summary: 'What listens.' }];
const TEN = Array.from({ length: 10 }, (_, one) => one);
const rules = (on: boolean) => ({
    rules: TEN.map((one) => ({
        id: `r${String(one)}`,
        kind: 'acts',
        on: one === 4 && on,
        sentence: `Rule ${String(one)}.`,
    })),
    upkeep: '03:00',
});
const images = (state: string) => ({
    images: TEN.map((one) => ({
        name: `image${String(one)}`,
        state: one === 4 ? state : 'here',
        system: 'linux',
    })),
});
const listening = (reach: string) => ({
    listening: TEN.map((one) => ({
        port: 4000 + one,
        program: `node${String(one)}`,
        reach: one === 4 ? reach : 'private',
    })),
});

type Page = {
    readonly answers: readonly [before: object, after: object];
    readonly call: string;
    readonly drawn: (fleet: Fleet) => ReactElement;
    readonly place: Place;
    readonly row: string;
};

const PAGES: readonly Page[] = [
    {
        answers: [rules(false), rules(true)],
        call: 'rules.list',
        drawn: (fleet) => at('#/overview/rules', fleet),
        place: { name: '.rs', rows: '.rrow' },
        row: 'Rule 4.',
    },
    {
        answers: [images('here'), images('older')],
        call: 'images.list',
        drawn: (fleet) => at('#/library/images', fleet),
        place: { name: 'h3', rows: '.sp-system-card' },
        row: 'image4',
    },
    {
        answers: [listening('private'), listening('needs-you')],
        call: 'ports.list',
        drawn: (fleet) => drawn(<ports.Tab machine="m1" />, fleet, heard()),
        place: { name: 'td', rows: '.ports tbody tr' },
        row: '4004',
    },
];

describe('steady', () => {
    test.each(PAGES)(
        'an act from the command line redraws its own row of $call alone',
        async ({ answers: [before, after], call, drawn: page, place, row }) => {
            // Given - a page of ten rows, wired as the window is, and no act of this window
            const engine = holding();
            const fleet = engineFleet({
                acts: actsOf(),
                timer: clock(),
                transport: engine.transport,
            });
            follow(fleet.devices);
            follow(fleet.extensions);
            engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
            engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
            engine.of('extensions.list')[0]?.tell(line({ answer: { extensions: PORTS } }));
            let told: Awaited<ReturnType<typeof redrawnBy>>[] = [];
            let asked: number[] = [];
            await component.render(page(fleet), async (visitor) => {
                for (const one of engine.of(call)) {
                    one.tell(line({ answer: before }));
                }
                await visitor.see(content(row, { exact: true }));
                const were = engine.of(call).length;

                // When - the engine tells what another client changed, then the same words again
                const first = await redrawnBy([place], async () => {
                    await changed(engine, call, { answer: after });
                });
                const second = await redrawnBy([place], async () => {
                    await changed(engine, call, { answer: after });
                });
                told = [first, second];
                asked = [were, engine.of(call).length];
            });

            // Then - one row of ten is drawn again, then none, and the page asked nothing more
            expect(told).toStrictEqual([[{ drawn: [row], held: 10 }], [{ drawn: [], held: 10 }]]);
            expect(asked).toStrictEqual([1, 1]);
        },
    );
});
