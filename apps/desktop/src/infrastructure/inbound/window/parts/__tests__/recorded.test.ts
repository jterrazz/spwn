import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../../../../../application/fleet/entry.ts';
import { description } from '../recorded.tsx';

const refusedOf = (name: string): JournalEntry => ({
    asker: { creation: 'x@1', name, needs: 'machines:manage' },
    at: 0,
    call: 'machines.create',
    duration: 0,
    result: 'refused',
    what: 'refused',
    where: 'scratch',
    who: 'machines.create',
});

describe('recorded', () => {
    test.each(['you', 'Spwn', 'The owner', 'preview'])(
        'a machine named %s is said to be a machine, and not named on its own page',
        (name) => {
            // Given - what a machine was refused
            const entry = refusedOf(name);

            // Then - nobody takes it for a person or the app
            const why = 'ould not create scratch. It may not create or delete machines.';
            expect(description(entry)).toBe(`Machine ${name} c${why}`);
            expect(description(entry, 'its')).toBe(`C${why}`);
        },
    );
});
