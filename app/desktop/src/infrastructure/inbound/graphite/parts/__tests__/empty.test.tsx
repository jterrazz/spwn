import { button, component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { EmptyState } from '../empty.tsx';

describe('empty', () => {
    test('an empty state is the sleeping ghost, one sentence, the verb, its command and Docs', async () => {
        // Given - an empty Machines page, whose Docs link is followed
        const opened: string[] = [];
        const result = await component.render(
            <EmptyState
                command="spwn spawn"
                docs={() => {
                    opened.push('docs');
                }}
                sentence="No machine matches these filters."
                verb={<button type="button">Clear</button>}
            />,
            async (visitor) => {
                await visitor.click(button('Docs'));
            },
        );

        // Then - the ghost is 64 px asleep, the parts come in order, and Docs answered
        expect(result.html.text).toContain('class="ghost sleep" fill="none" height="64"');
        await expect(result.tree).toMatch(`- text: No machine matches these filters.
- button "Clear"
- code: spwn spawn
- button "Docs"`);
        expect(opened).toStrictEqual(['docs']);
    });
});
