import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { AsOf } from '../asof.tsx';

describe('asof', () => {
    test('a value kept from the last read is faded and says when it was read', async () => {
        // Given - the free memory of a device that stopped answering
        const result = await component.render(<AsOf at="Dec 10">19 GB free</AsOf>);

        // Then - the value, then its time in mono
        expect(result.html.text).toBe(
            '<span class="asof"><span class="asv">19 GB free</span> <span class="mono t3">as of Dec 10</span></span>',
        );
    });
});
