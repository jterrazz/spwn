import { component, heading } from '@jterrazz/test';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { fixtureFleet } from '../../../../outbound/fixture/fleet.ts';
import { Composed } from '../composed.tsx';
import { useFleet } from '../fleeted.tsx';
import type { PageModule } from '../modules.ts';

function Counting(): ReactElement {
    const { clock, fleet } = useFleet();
    const [devices, setDevices] = useState(0);
    useEffect(
        () =>
            fleet.devices((read) => {
                setDevices(read.kind === 'read' ? read.value.length : 0);
            }),
        [fleet],
    );
    return <h1>{`${String(devices)} devices at ${String(clock())}`}</h1>;
}

const PAGES: readonly PageModule[] = [{ Page: Counting, routes: ['machines'] }];

describe('fleeted', () => {
    test('a page reads the fleet and the clock the composition was handed, through the shell', async () => {
        // Given - the window composed on the fixture, on Machines
        globalThis.history.replaceState(null, '', '#/machines');
        const fleet = fixtureFleet({
            timer: { after: () => () => undefined, now: () => new Date(0) },
        });
        const result = await component.render(
            <Composed
                clock={() => 7}
                find={() => undefined}
                fleet={fleet}
                pages={PAGES}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.see(heading('3 devices at 7'));
            },
        );

        // Then - nothing was said wrong
        expect(result.errors.text).toBe('');
    });
});
