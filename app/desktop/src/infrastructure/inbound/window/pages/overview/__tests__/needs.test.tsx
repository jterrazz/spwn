import { button, component, content, heading } from '@jterrazz/test';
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
        expect(text).toContain('Mac mini: the clock check fails');
        expect(result.html.text).not.toContain('clock-synced');
    });

    test('unfolds what can wait into Soon and Can wait, a place where the owner fixes it standing for a verb', async () => {
        // Given - one need of now, one of soon and one that can wait, the later two unfolded
        const update: Need = {
            band: 'will',
            id: 'os',
            machine: 'macbook-pro',
            resolution: {
                kind: 'place',
                where: 'In System Settings › General › Software Update',
            },
            sentence: 'Spwn does not install macOS updates.',
            text: 'macOS 26.2 waits to be installed',
        };
        const old: Need = { ...update, band: 'wait', id: 'old', text: 'its backup is a week old' };
        const page = postGiven({ needs: told([off, old, update]) });
        const result = await component.render(page, async (visitor) => {
            await visitor.click(button('2 later'));
            await visitor.see(content('Hide what can wait'));
        });

        // Then - each band holds its need, the system update a place and no verb
        expect(flat(result.content.text)).toMatch(
            /Soon[\s\S]*MacBook Pro: macOS 26\.2 waits[\s\S]*In System Settings › General › Software Update[\s\S]*Can wait[\s\S]*MacBook Pro: its backup is a week old/u,
        );
    });
});
