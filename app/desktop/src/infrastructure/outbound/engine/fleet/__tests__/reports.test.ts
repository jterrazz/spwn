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

    test('a job whose last run failed or whose program is gone is told broken, and no other', () => {
        // Given - one of each, and one that runs
        const jobs = jobsOf({
            automations: ['failing', 'orphan', 'spwn'].map((group) => ({
                group,
                label: group,
                run: 'waiting',
            })),
            folded: [],
        });

        // Then - the two that need a look
        expect(jobs?.map((job) => job.broken === true)).toStrictEqual([true, true, false]);
    });
});
