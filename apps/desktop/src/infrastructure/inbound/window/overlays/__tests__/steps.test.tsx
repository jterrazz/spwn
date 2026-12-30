import { describe, expect, test } from 'vitest';

import { libraryOf } from '../../../../outbound/engine/fleet/documents.ts';
import { stepsOf } from '../steps.tsx';

describe('Steps', () => {
    test('a tool is told by its title in the Library, and by its own name without one', () => {
        // Given - two tools of a job, one of which the Library titles
        const files = [
            { name: '@spwn/clock-synced', summary: 'The clock.', title: 'Clock check' },
            { name: '@spwn/ripgrep', summary: 'Search.' },
        ];
        const library = libraryOf({
            sources: [{ source: 'spwn', kinds: [{ kind: 'plugin', files }] }],
        });
        const tools = [{ name: '@spwn/clock-synced' }, { name: '@spwn/ripgrep', version: '14' }];
        const steps = stepsOf({
            count: 1,
            device: 'Lab Mac',
            images: [],
            job: {
                defaults: {},
                file: '@spwn/reverse-engineer',
                packs: [],
                snapshot: 'sha256:1',
                tools,
            },
            library: library ?? [],
            values: {},
        });

        // Then - no slug where a title is known, and no title made up
        expect(steps.find((one) => one.named)?.detail).toBe('Clock check · ripgrep 14');
    });
});
