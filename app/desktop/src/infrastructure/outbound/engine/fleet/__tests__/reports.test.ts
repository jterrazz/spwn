import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { storeOf } from '../../store.ts';
import { jobsOf, journalOf } from '../reports.ts';
import { clock, heard, holding, last, line, valueOf } from './bench.ts';

describe('reports', () => {
    test('a background job named known does not become a category', () => {
        // Given - an individual automation and a folded group with identical names
        const jobs = jobsOf({
            automations: [{ label: 'known', group: 'other', run: 'running' }],
            folded: [{ group: 'known', jobs: 4 }],
        });
        // Then - only the folded group gets the category label
        expect(jobs).toStrictEqual([
            { name: 'known', running: true, state: 'Running' },
            { many: 4, name: 'known', state: 'Not named' },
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

    test('a job keeps the app the engine names, and no app when it names none', () => {
        // Given - a job of an app, one of Spwn's own and one of neither
        const jobs = jobsOf({
            automations: [
                { app: 'Docker', group: 'known', label: 'a', run: 'running' },
                { app: '', group: 'spwn', label: 'b', run: 'waiting' },
                { app: '', group: 'unknown', label: 'c', run: 'waiting' },
            ],
            folded: [],
        });

        // Then - each its own
        expect(jobs?.map((job) => job.app)).toStrictEqual(['Docker', 'Spwn', undefined]);
    });

    test.each([
        [
            'rules.machine-unproved',
            'dev and 1 other',
            'Spwn cannot be sure it made what is there. Delete the ones you do not need',
        ],
        [
            'rules.machine-unproved',
            'dev',
            'Spwn cannot be sure it made what is there. Delete it if you do not need it',
        ],
        ['rules.machine-not-ours', 'dev and 2 others', 'Spwn did not make what is there now'],
        ['machine.not-ours', 'dev and 2 others', 'Spwn did not make what is there now'],
        ['machine.not-ours', 'dev', 'Spwn did not make what is there now'],
    ])('a clean-up that stopped at %s says of %s why it stayed', (failure, target, why) => {
        // Given - a night that met a machine it could not remove
        const engine = holding();
        const store = storeOf({ timer: clock(), transport: engine.transport });
        const lines = heard(journalOf(store));
        const at = '2026-12-13T03:00:00Z';
        const one = {
            at,
            call: 'machines.cleanup',
            failure,
            outcome: 'failed',
            target,
        };
        engine.of('journal.show')[0]?.tell(line({ answer: { lines: [one] } }));

        // Then - what it left, why, and what to do
        const said = servedOf(valueOf(last(lines)));
        expect(said?.[0]?.sentence).toBe(`It left ${target}: ${why}`);
    });
});
