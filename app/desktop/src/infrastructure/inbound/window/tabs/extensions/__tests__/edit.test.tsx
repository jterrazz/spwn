import { button, component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { module as network } from '../../network/tab.tsx';
import { module as usage } from '../../usage/tab.tsx';
import { fixture, once } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

// value: the fleet as the engine names its extensions: the Usage tab's is activity, the Network tab's is ports.
function engineNamed(): Fleet {
    const fleet = fixture();
    const named: Readonly<Record<string, string>> = { network: 'ports', usage: 'activity' };
    const extensions = once(fleet.extensions).map((one) => ({
        ...one,
        id: named[one.id] ?? one.id,
    }));
    return {
        ...fleet,
        extensions: (told) => {
            told({ at: 0, kept: false, kind: 'read', value: extensions });
            return () => undefined;
        },
    };
}

describe('edit', () => {
    test('the Network tab sends settings.unset by the engine name ports', async () => {
        // Given - Network on web-server, changed there, its extension named ports by the engine
        const got = heard();
        const { Tab } = network;

        // When - its own value is dropped for All machines'
        await component.render(
            drawn(<Tab machine="web-server" />, engineNamed(), got),
            async (visitor) => {
                await visitor.click(button("Use All machines' value"));
            },
        );

        // Then - the call names the engine's extension, never the tab
        expect(got.asked.map((one) => JSON.stringify(one))).toStrictEqual([
            expect.stringContaining('settings unset ports'),
        ]);
        expect(got.failed).toStrictEqual([]);
    });

    test('the Usage tab sends settings.set by the engine name activity', async () => {
        // Given - Usage on the Mac mini, its extension named activity by the engine
        const got = heard();
        const { Tab } = usage;

        // When - its value is changed for this machine
        const result = await component.render(
            drawn(<Tab machine="mac-mini" />, engineNamed(), got),
            async (visitor) => {
                await visitor.click(button('Change for this machine…'));
                await visitor.see(content('spwn-next settings set activity', { exact: false }));
            },
        );

        // Then - the line it shows names the engine's extension
        expect(result.content.text).toContain('spwn-next settings set activity');
        expect(result.content.text).not.toContain('settings set usage');
    });
});
