import { component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { fixture } from '../../extensions/__tests__/demo.ts';
import { drawn, heard } from '../../extensions/__tests__/drawn.tsx';
import type { Body } from '../body.ts';
import { WidgetBox } from '../widget.tsx';
import type { Widget } from '../widgets.ts';

const room: Extract<Body, { kind: 'room' }> = {
    kind: 'room',
    segments: [{ colour: '--m1', name: 'dev', size: 8, width: 12 }],
};

// value: the card of a Mac's memory over what is known of it.
async function draw(body: Body): Promise<string> {
    const widget: Widget = {
        body,
        figure: false,
        key: 'capacity',
        title: 'Memory',
        w: 1,
        wm: 1,
        wp: 1,
    };
    const acting = { closed: () => false, run: () => undefined };
    const card = <WidgetBox acting={acting} place="mac-mini" widget={widget} />;
    const { content: read } = await component.render(
        drawn(card, fixture('drawn'), heard()),
        async (visitor) => {
            await visitor.see(content('dev', { exact: false }));
        },
    );
    return read.text;
}

describe('widget', () => {
    test('what macOS keeps of the memory is said not measured when it is not, and never 0', async () => {
        // Given - a Mac whose own share is not read, then one whose share is
        const [unread, read] = [
            await draw(room),
            await draw({ ...room, kept: { size: 9, width: 14 } }),
        ];

        // Then - the first says so in words, and the second its size
        expect(unread).toContain('macOS not measured');
        expect(unread).not.toMatch(/macOS\s*0/u);
        expect(read).toMatch(/macOS\s*9\sGB/u);
        expect(read).not.toContain('not measured');
    });
});
