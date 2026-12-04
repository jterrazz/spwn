import type { Extension } from '@spwn/core/extension';
import { readFileSync } from 'node:fs';

import { extensions } from '../extensions.ts';
import { actsFile, emitActs } from './__setup__/acts.ts';

describe('acts', () => {
    test('the acts the desktop’s process lets through are the ones the pages of the program declare, as generated', () => {
        // Given - the file next.rs includes, and what the list of the program generates
        const written = readFileSync(actsFile, 'utf8');

        // Then - the file is what its source generates: a page's act added and not generated again is red here
        expect(written).toBe(emitActs(extensions));
    });

    test('each act is listed once, in the order of its name, whatever page and extension declare it', () => {
        // Given - two extensions whose pages declare acts out of order, one of them twice
        const parts = [
            { name: 'one', pages: [{ acts: ['one.b', 'one.a'] }, { acts: ['two.a'] }] },
            { name: 'two', pages: [{ acts: ['two.a'] }, {}] },
            { name: 'three' },
        ] as unknown as readonly Extension[];

        // Then - the three acts once each, sorted, counted in the array's type
        expect(emitActs(parts)).toBe(
            [
                '// value: the calls a button of a page of the program makes, the acts the desktop asks of the engine; written by',
                '// `make generate` from the pages the program lists.',
                'pub const ACTS: [&str; 3] = [',
                '    "one.a",',
                '    "one.b",',
                '    "two.a",',
                '];',
                '',
            ].join('\n'),
        );
    });
});
