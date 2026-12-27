import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { FULL, useOf } from '../kept.ts';

const SRC = new URL('../../../', import.meta.url);

const SOURCES = readdirSync(SRC, { encoding: 'utf8', recursive: true }).filter(
    (file) => /\.tsx?$/u.test(file) && !file.includes('__tests__'),
);

describe('kept', () => {
    test('the limit of a disk is written once, so no two pages can disagree on a full disk', () => {
        // Given - every source of the app
        expect(SOURCES).toContain('application/fleet/kept.ts');

        // When - each line that writes a share of 85% is listed
        const written = SOURCES.flatMap((file) =>
            readFileSync(new URL(file, SRC), 'utf8')
                .split('\n')
                .filter(
                    (line) => !line.trim().startsWith('//') && /(?<!\d)0?\.85(?!\d)/u.test(line),
                )
                .map((line) => `${file}: ${line.trim()}`),
        );

        // Then - the one constant
        expect(written).toStrictEqual(['application/fleet/kept.ts: export const FULL = 0.85;']);
    });

    test('a disk is full once its limit is reached', () => {
        // Given - a disk just under the limit, and one at it
        const [under, at] = [16, 15].map((free) => useOf({ free, parts: [], total: 100 }));

        // Then - only the second is full
        expect([under?.full, at?.full, FULL]).toStrictEqual([false, true, 0.85]);
    });
});
