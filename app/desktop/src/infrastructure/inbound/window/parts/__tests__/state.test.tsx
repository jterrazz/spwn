import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { StateWord } from '../state.tsx';

describe('state', () => {
    test('a normal state is a silent dot whose word stays for a screen reader and in the tooltip', async () => {
        // Given - a running machine
        const result = await component.render(<StateWord normal tone="ok" word="Running" />);

        // Then - no visible word, the word read aloud
        expect(result.html.text).toBe(
            '<span aria-label="Running" class="st" role="img" title="Running"><i aria-hidden="true" class="dot" data-tone="ok"></i><span class="vh-only">Running</span></span>',
        );
        await expect(result.tree).toMatch('- img "Running"');
    });

    test('a state that is not normal is a dot and its word', async () => {
        // Given - a machine that stopped
        const result = await component.render(
            <StateWord normal={false} tone="off" word="Stopped" />,
        );

        // Then - the word is drawn beside its ring
        expect(result.html.text).toBe(
            '<span class="st"><i aria-hidden="true" class="dot" data-tone="off"></i>Stopped</span>',
        );
    });
});
