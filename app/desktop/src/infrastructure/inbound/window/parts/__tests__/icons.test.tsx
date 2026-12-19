import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { Icon } from '../icons.tsx';

describe('icons', () => {
    test('an icon is drawn on 16 units with the one stroke, hidden from a screen reader', async () => {
        // Given - the chevron a need row unfolds with
        const result = await component.render(<Icon name="chev" />);

        // Then - the demo's drawing, stroke 1.4, round caps
        expect(result.html.text).toBe(
            '<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4" viewBox="0 0 16 16"><path d="m6 4 4 4-4 4"></path></svg>',
        );
    });
});
