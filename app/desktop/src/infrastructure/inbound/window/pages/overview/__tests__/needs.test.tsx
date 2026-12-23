import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Need } from '../../../../../../application/fleet/model.ts';
import { flat, postGiven } from './drawn.tsx';
import { titled, told } from './titled.ts';

const off: Need = {
    band: 'now',
    id: 'clock',
    machine: 'mac-mini',
    resolution: { kind: 'place', where: 'System Settings' },
    sentence: 'Turn it on.',
    text: 'clock-synced is off, and its Machinefile expects on',
};

describe('needs', () => {
    test('a need of a check is said by the title of that check', async () => {
        // Given - the Command post, with one need the engine says by a short name
        const page = postGiven({ library: told(titled), needs: told([off]) });
        const result = await component.render(page, async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - the title, wherever that sentence is drawn
        const text = flat(result.content.text);
        expect(text).toContain('Clock check is off, and its Machinefile expects on');
        expect(result.html.text).not.toContain('clock-synced');
    });
});
