import { describe, expect, test } from 'vitest';

import { jobsOf } from '../reports.ts';

describe('reports', () => {
    test('a background job named known does not become a category', () => {
        // Given - an individual automation and a folded group with identical names
        const jobs = jobsOf({
            automations: [{ label: 'known', group: 'other', run: 'running' }],
            folded: [{ group: 'known', jobs: 4 }],
        });
        // Then - only the folded group gets the category label
        expect(jobs).toStrictEqual([
            { name: 'known', state: 'running' },
            { name: 'Known apps', state: '4' },
        ]);
    });
});
