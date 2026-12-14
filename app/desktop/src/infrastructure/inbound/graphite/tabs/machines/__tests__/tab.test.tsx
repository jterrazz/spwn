import { button, component, content, heading, main, within } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Route } from '../../../../../../application/routes/route.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Composed } from '../../../shell/composed.tsx';
import { tabsOf } from '../../../shell/modules.ts';
import type { PageModule } from '../../../shell/modules.ts';
import { module } from '../tab.tsx';

function Bare({ route }: { readonly route: Route }): ReactElement {
    const machine = route.page === 'machine' ? route.machine : '';
    return (
        <>
            <h1>{machine}</h1>
            <module.Tab machine={machine} />
        </>
    );
}

const BARE: PageModule = { Page: Bare, routes: ['machine'] };

function tab(machine: string, variant: Variant = 'drawn'): ReactElement {
    globalThis.history.replaceState(null, '', `#/machine/${machine}/machines`);
    return (
        <Composed
            clock={() => Date.parse('2026-12-13T10:00:00Z')}
            find={() => undefined}
            fleet={fixtureFleet({ timer: { after: () => () => undefined }, variant })}
            pages={[BARE]}
            tabs={[module]}
        />
    );
}

describe('tab', () => {
    test("a device's Machines tab applies to a device alone", () => {
        // Given - the tabs of a device and of a machine
        const tabs = [
            tabsOf([module], { device: true, id: 'mac-mini' }),
            tabsOf([module], { device: false, id: 'web-server' }),
        ];

        // Then - a device has the tab, a machine does not
        expect(tabs).toStrictEqual([['overview', 'machines'], ['overview']]);
    });

    test('draws its machines as the Machines card, without the device row or a box, and Spawn here', async () => {
        // Given - the Mac mini's tab
        const result = await component.render(tab('mac-mini'), async (visitor) => {
            await visitor.see(heading('Its machines'));
        });

        // Then - its four machines, no checkbox, no device row, Spawn here offered
        expect(result.html.text.match(/<tr class="go[^"]*"/gu)).toHaveLength(4);
        expect(result.html.text).not.toContain('class="cbx"');
        expect(result.html.text).not.toContain('class="go hostrow');
        expect(result.content.text).toContain('Spawn here');
    });

    test('an unreachable device offers no spawn', async () => {
        // Given - the old Mac mini's tab
        const result = await component.render(tab('mac-mini-old'), async (visitor) => {
            await visitor.see(within(main(), button('studio-infrastructure')));
        });

        // Then - its machine, said unreachable, and no Spawn here
        expect(result.content.text).not.toContain('Spawn here');
        expect(result.content.text).toContain('Unreachable');
    });

    test('on the engine source, machines it does not read are said not read, never "none"', async () => {
        // Given - the MacBook Pro, whose machines the engine does not serve
        const result = await component.render(tab('macbook-pro', 'unserved'), async (visitor) => {
            await visitor.see(content('Its machines are not read yet.'));
        });

        // Then - it never claims no machine runs there
        expect(result.content.text).not.toContain('No machine runs here yet.');
    });
});
