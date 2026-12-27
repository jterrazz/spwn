import { button, component } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { useState } from 'react';
import { describe, expect, test } from 'vitest';

import { Ghost } from '../ghost.tsx';
import type { Pose } from '../ghost.tsx';

function Turning({ poses }: { readonly poses: readonly Pose[] }): ReactElement {
    const [at, move] = useState(0);
    return (
        <>
            <Ghost pose={poses[at] ?? 'sleep'} size={20} />
            <button
                onClick={() => {
                    move(at + 1);
                }}
                type="button"
            >
                Next
            </button>
        </>
    );
}

// value: the class of the ghost at each of its poses, one after the other.
async function walked(poses: readonly Pose[]): Promise<readonly string[]> {
    const seen: string[] = [];
    const note = () => {
        seen.push(document.querySelector('.ghost')?.getAttribute('class') ?? '');
    };
    await component.render(<Turning poses={poses} />, async (visitor) => {
        await visitor.see(button('Next'));
        note();
        for (const _ of poses.slice(1)) {
            await visitor.click(button('Next'));
            note();
        }
    });
    return seen;
}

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

    test('the first answer turns nothing, and each pose after it does', async () => {
        // Given - a ghost drawn before anything was read, then what was read, then an act and its end
        const seen = await walked(['breath', 'sleep', 'fill', 'sleep']);

        // Then - it moves from the act on, never for a reading that arrives
        expect(seen).toStrictEqual([
            'ghost breath',
            'ghost sleep',
            'ghost fill turned',
            'ghost sleep turned',
        ]);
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
