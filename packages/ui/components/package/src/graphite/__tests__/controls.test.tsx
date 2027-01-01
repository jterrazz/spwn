import { component, testId } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { SwitchRow } from '../controls.tsx';

describe('controls', () => {
    test('an unread setting has no editable value', async () => {
        // Given - the operating system cannot answer
        const result = await component.render(
            <SwitchRow state={{ reason: 'Unavailable' }} title="Launch" />,
        );
        // Then - it stays distinguishable from off
        expect(result.html.text).toContain('aria-disabled="true"');
        expect(result.html.text).toContain('Unavailable');
    });

    test('a measured setting emits a requested value and waits for the caller', async () => {
        // Given - a caller has not yet accepted a change
        const requests: boolean[] = [];
        const result = await component.render(
            <SwitchRow
                identifier="switch-proof"
                state={{
                    checked: false,
                    onChange: (value) => {
                        requests.push(value);
                    },
                }}
                title="Launch"
            />,
            async (visitor) => {
                // testId: no switch selector in the component visitor
                await visitor.click(testId('switch-proof'));
            },
        );
        // Then - the request does not replace the input value
        expect(requests).toStrictEqual([true]);
        expect(result.html.text).toContain('aria-checked="false"');
    });
});
