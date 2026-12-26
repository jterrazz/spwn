import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const WINDOW = join(import.meta.dirname, '../..');
const PICKED = /type="(?:checkbox|radio|range)"|readOnly/u;

describe('typed', () => {
    test('every field of the window is read as it is typed, corrected by nobody', () => {
        // Given - each input the window draws, where something is typed
        const inputs = readdirSync(WINDOW, { recursive: true, encoding: 'utf8' })
            .filter((path) => path.endsWith('.tsx') && !path.includes('__tests__'))
            .flatMap((path) =>
                readFileSync(join(WINDOW, path), 'utf8')
                    .split('<input')
                    .slice(1)
                    .map((rest) => ({ path, words: rest.split('/>')[0] ?? '' })),
            )
            .filter(({ words }) => !PICKED.test(words));

        // Then - there are several, and none is left to macOS
        expect(inputs.length).toBeGreaterThan(5);
        expect(
            inputs.filter(({ words }) => !words.includes('{...AS_TYPED}')).map(({ path }) => path),
        ).toStrictEqual([]);
    });
});
