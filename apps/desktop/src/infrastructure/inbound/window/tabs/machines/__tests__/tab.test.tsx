import { button, component, content, heading, main, within } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Route } from '../../../../../../application/routes/route.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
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

function tab(machine: string, variant: Variant = 'drawn', seen: string[] = []): ReactElement {
    globalThis.history.replaceState(null, '', `#/machine/${machine}/machines`);
    return (
        <Overlaying seen={seen}>
            <Composed
                clock={() => Date.parse('2026-12-13T10:00:00Z')}
                find={() => undefined}
                fleet={fixtureFleet({ timer: { after: () => () => undefined }, variant })}
                pages={[BARE]}
                tabs={[module]}
            />
        </Overlaying>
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
            await visitor.see(heading('Guests on Mac mini'));
        });

        // Then - its four machines, no checkbox, no device row, Spawn here offered
        expect(result.html.text.match(/<tr class="go[^"]*"/gu)).toHaveLength(4);
        expect(result.html.text).not.toContain('class="cbx"');
        expect(result.html.text).not.toContain('class="go hostrow');
        expect(result.content.text).toContain('Spawn here');
    });

    test('the spawn sheet of the overlays opens from Spawn here, on the device', async () => {
        // Given - the Mac mini's tab
        const seen: string[] = [];
        await component.render(tab('mac-mini', 'drawn', seen), async (visitor) => {
            // When - the owner presses Spawn here
            await visitor.click(button('Spawn here'));
        });

        // Then - the spawn sheet is opened on the Mac mini
        expect(seen).toStrictEqual(['spawn on mac-mini']);
    });

    test('an unreachable device offers no spawn', async () => {
        // Given - the old Mac mini's tab
        const result = await component.render(tab('mac-mini-old'), async (visitor) => {
            await visitor.see(within(main(), button('strand-superstructure')));
        });

        // Then - its machine, said away, and no Spawn here
        expect(result.content.text).not.toContain('Spawn here');
        expect(result.content.text).toContain('Away since Dec 10');
    });

    test('on the engine source, machines it does not read are said not read, never "none"', async () => {
        // Given - the MacBook Pro, whose machines the engine does not serve
        const result = await component.render(tab('macbook-pro', 'unserved'), async (visitor) => {
            await visitor.see(content('Its machines are not read yet.'));
        });

        // Then - it never claims no machine runs there
        expect(result.content.text).not.toContain('No machine runs here yet.');
        expect(result.content.text).toContain('spwn-next machines list');
    });

    test('a Mac with no machine offers one, with the room it has for it', async () => {
        // Given - the measuring Mac, alone
        const result = await component.render(tab('This%20Mac', 'real'), async (visitor) => {
            await visitor.see(content('There is room for one', { exact: false }));
        });

        // Then - its free memory and disk, and one Spawn here, with no command the CLI does not have
        expect(result.content.text.replaceAll(/\s+/gu, ' ')).toMatch(
            /No machine runs here yet\. There is room for one: \d+ GB of memory and 392 GB of disk free\./u,
        );
        expect(result.content.text.match(/Spawn here/gu)).toHaveLength(1);
        expect(result.content.text).not.toContain('spwn-next');
    });
});
