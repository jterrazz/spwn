import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { Computer, pathOf } from '../computer.tsx';

describe('computer', () => {
    test.each([
        ['asleep', false],
        ['waking', false],
        ['live', true],
    ] as const)('%s says whether it runs', async (life, runs) => {
        // Given - one computer at one moment of its life
        const result = await component.render(
            <Computer life={life} mark={null} says="Compares builds." title="Reverse engineer" />,
        );

        // Then - one title, and the green dot only when it is alive
        expect(result.html.text.match(/<h1/gu)).toHaveLength(1);
        expect(result.html.text.includes('data-tone="ok"')).toBe(runs);
    });

    test('a sample that was missed cuts the line', () => {
        // Given - four samples, the second never read
        const path = pathOf({ bars: [0, 0, 50, 100], gaps: [1], max: 100 });

        // Then - two strokes, and nothing drawn between them
        expect(path).toBe('M0 31.0M2 16.0L3 1.0');
    });
});
