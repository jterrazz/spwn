import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { Dots } from '../dots.tsx';

import sheet from '../parts.css?inline';

const FACTS = ['Uninstalled', 'Rosetta 2', 'web-server'].map((one) => [one, one] as const);

// value: how far each dot is drawn from the edge its line starts at, for each line of the facts.
function dots(): readonly boolean[] {
    const edge = document.querySelector('.dots')?.getBoundingClientRect().left ?? 0;
    return [...document.querySelectorAll('.dots i')].map(
        (one) => one.getBoundingClientRect().right > edge + 1,
    );
}

describe('dots', () => {
    test.each([
        [600, [true, true]],
        [100, [false, false]],
    ])(
        'at %i px, a dot stands between two facts and never at the end of a line',
        async (width, seen) => {
            // Given - three facts in a box of that width
            let drawn: readonly boolean[] = [];
            const result = await component.render(
                <div style={{ width }}>
                    <style>{sheet}</style>
                    <Dots parts={FACTS} />
                </div>,
                async () => {
                    drawn = dots();
                    await Promise.resolve();
                },
            );

            // Then - the dot of a fact that starts a line is out of the box, and the sentence is whole
            expect(drawn).toStrictEqual(seen);
            expect(result.content.text.replaceAll(/\s+/gu, ' ')).toBe(
                'Uninstalled · Rosetta 2 · web-server',
            );
        },
    );

    test('a button that starts a line keeps the left of its focus ring', async () => {
        // Given - facts too long for one line, a button among them
        let cut = '';
        await component.render(
            <div style={{ width: 100 }}>
                <style>{sheet}</style>
                <Dots parts={FACTS} />
            </div>,
            async () => {
                const box = document.querySelector('.dots');
                cut = box === null ? '' : globalThis.getComputedStyle(box).clipPath;
                await Promise.resolve();
            },
        );

        // Then - the box is cut past the 4 px of the ring on every side
        expect(cut).toBe('inset(-4px)');
    });
});
