import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Storage } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { module } from '../../storage/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

// value: the Storage tab over what the engine serves, once `title` is drawn.
async function draw(value: Storage, title: string) {
    const { Tab } = module;
    const fleet: Fleet = {
        ...fixture('unserved'),
        storage: () => (told) => {
            told({ at: 0, kept: false, kind: 'read', value });
            return () => undefined;
        },
    };
    return await component.render(
        drawn(<Tab machine="development-linux" />, fleet, heard()),
        async (visitor) => {
            await visitor.see(heading(title));
        },
    );
}

const DISK = 'What its disk holds';

describe('storage', () => {
    test('the System images are a line of their own, out of the total', async () => {
        // Given - a disk of 494 GB, and 58.2 GB of images beside it; then a machine that keeps none
        const held: Storage = {
            free: 94,
            parts: [],
            rest: { name: 'Used', size: 400 },
            total: 494,
        };

        // When - each is drawn
        const [mac, machine] = [
            await draw({ ...held, images: 58.2 }, DISK),
            await draw(held, DISK),
        ];

        // Then - the total is the disk's, and the images stand once after it, where there are some
        expect(mac.content.text).toMatch(
            /494\sGB in all[\s\S]*System images\s*Kept to make new machines\.\s*Not added to the total above\.\s*58\.2\sGB/u,
        );
        expect(mac.html.text.match(/System images/gu)?.length).toBe(1);
        expect(machine.content.text).not.toContain('System images');
    });
});
