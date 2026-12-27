import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { Ghost } from '../ghost.tsx';

describe('ghost', () => {
    test('the ghost leans back 9 degrees, keeps a 1.4 px stroke at each size, and fills only while an operation runs', async () => {
        // Given - the engine line's ghost filling, an empty state's sleeping, the calm one looking
        const line = await component.render(<Ghost pose="fill" size={20} />);
        const empty = await component.render(<Ghost pose="sleep" size={64} />);
        const calm = await component.render(<Ghost pose="look" size={120} />);

        // Then - the stroke scales against the size, the fill is drawn once, the sleeping eye is a line
        expect(line.html.text).toMatch(
            /^<svg aria-hidden="true" class="ghost fill" fill="none" height="20" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="6\.72" viewBox="0 0 96 96" width="20"><defs><clipPath id="(?<id>[^"]+)">.*<g transform="rotate\(-9 48 48\)"><g class="gb"><rect class="gf" clip-path="url\(#\k<id>\)" fill="var\(--busy\)" height="60" opacity="\.35" stroke="none" width="56" x="20" y="20"><\/rect>/u,
        );
        expect(empty.html.text).toContain('stroke-width="2.10"');
        expect(empty.html.text).toContain('<path class="eye" d="M49 46h12"></path>');
        expect(calm.html.text).toContain('stroke-width="1.12"');
    });

    test('the ghost is hidden from a screen reader unless its caller names it', async () => {
        // Given - the engine line's ghost, named by the engine's state
        const result = await component.render(
            <Ghost name="Engine ready · 1.0.0-beta.5 · 3 need you" pose="look" size={20} />,
        );

        // Then - it is one image under that name
        await expect(result.tree).toMatch('- img "Engine ready · 1.0.0-beta.5 · 3 need you"');
    });
});
