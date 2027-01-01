import { component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Image } from '../../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

const image = (name: string, usedBy: Image['usedBy'], size: Image['size'] = UNSERVED): Image => ({
    name,
    size,
    state: 'here',
    system: 'macos',
    usedBy,
});

// value: the System images as the page lists them, once `seen` is drawn.
async function listed(value: readonly Image[], seen: string) {
    const fleet: Fleet = {
        ...fixtureFleet({ timer: { after: () => () => undefined } }),
        images: (told) => {
            told({ at: 0, kept: false, kind: 'read', value });
            return () => undefined;
        },
    };
    globalThis.history.replaceState(null, '', '#/library/images');
    return await component.render(
        <Overlaying>
            <Composed
                clock={() => 0}
                find={() => undefined}
                fleet={fleet}
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>,
        async (visitor) => {
            await visitor.see(content(seen));
        },
    );
}

describe('used', () => {
    test('each image says the machines made from it, that none was, or that they could not be read', async () => {
        // Given - an image three machines use, one none uses, and one whose users could not be read
        const value = [
            image('macos', ['builder', 'photos', 'web']),
            image('spare', []),
            image('ubuntu', UNSERVED),
        ];

        // When - they are listed
        const result = await listed(value, 'spare');

        // Then - names, None, and the unread one never said unused; no column of sizes and no dash
        const rows = [
            ...result.html.text.matchAll(/<article class="sp-system-card">.*?<\/article>/gsu),
        ].map(([row]) => row.replaceAll(/<[^>]*>/gu, '|'));
        const row = (name: string) => rows.find((one) => one.includes(`|${name}|`)) ?? '';
        expect(row('macos')).toMatch(/macOS.*builder, photos, web/su);
        expect(row('spare')).toMatch(/Nothing uses it.*None/su);
        expect(row('ubuntu')).toMatch(/On this device.*Could not be read/su);
        expect(row('ubuntu')).not.toContain('None');
        expect(rows.join(' ')).not.toMatch(/Size|—/u);
    });

    test('a measured image says its size, and one that was not is left empty, never 0', async () => {
        // Given - one of 54 GB, and one nobody could size
        const value = [image('macos', [], 54), image('ubuntu', [])];

        // When - they are listed
        const result = await listed(value, 'macos');

        // Then - one figure under Size, and no 0 nor dash
        expect(result.html.text).toContain('<th>Size</th>');
        expect(result.content.text).toMatch(/54\sGB/u);
        expect(result.content.text).not.toMatch(/\b0\sGB|—/u);
    });

    test('with no image, a sentence stands where the table would be empty', async () => {
        // Given - a device that keeps none
        const result = await listed([], 'No system image is here yet.');

        // Then - no heading of a column over nothing
        expect(result.content.text).not.toContain('Used by');
    });
});
