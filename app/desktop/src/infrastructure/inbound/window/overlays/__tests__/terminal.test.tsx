import { button, component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { module as machinePage } from '../../pages/machine/page.tsx';
import { Overlaid } from '../overlaid.tsx';
import { fleetOf } from './world.ts';

describe('terminal', () => {
    test.each([
        ['macbook-pro', ''],
        ['mac-mini', 'This Mac'],
        ['development-linux', 'development-linux'],
    ])('the header checks %s before reaching the shell', async (id, target) => {
        // Given - a known local place and a stand-in for the native shell
        const opened: string[] = [];
        globalThis.history.replaceState(null, '', `#/machine/${id}/overview`);
        const shell = {
            app: 'Spwn',
            system: 'macos',
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            terminal: async (machine: string) => {
                opened.push(machine);
                return { state: 'done' } as const;
            },
        } as const;
        const fleet = { ...fleetOf(), source: 'engine' as const };
        await component.render(
            <Overlaid
                clock={() => 0}
                fleet={fleet}
                pages={[machinePage]}
                shell={shell}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.click(button('Open terminal'));
            },
        );

        // Then - only the canonical local target leaves
        expect(opened).toStrictEqual(target ? [target] : []);
    });
});
