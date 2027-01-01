import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../../application/fleet/read.ts';
import { isUnfinished } from '../../../../../application/fleet/unfinished.ts';
import { description } from '../../../../inbound/window/parts/recorded.tsx';
import { storeOf } from '../../store.ts';
import { jobsOf, journalOf, linesOf } from '../reports.ts';
import applied from './applied.json' with { type: 'json' };
import { clock, heard, holding, last, line, valueOf } from './bench.ts';

// value: a sign-in on dev that ended with `failure`, and the cancel of an act kept beside it.
const cancelledOn = (target: string, failure: string) => [
    {
        at: '2026-12-13T03:00:00Z',
        call: 'operations.cancel',
        outcome: 'done',
        output: 'cancel of the sign-in on dev',
        target: 'dev',
    },
    {
        at: '2026-12-13T03:00:01Z',
        call: 'accounts.sign-in',
        failure,
        outcome: 'refused',
        output: 'sign-in to gh',
        sentence: 'the sign-in was cancelled',
        target,
    },
];

describe('reports', () => {
    // invariant: the sample is what the engine answers, held to it by `cut.test.ts` of the engine: the window concludes
    // from these very lines that a setup is left, or is not.
    test.each([
        ['cut', [applied.cut], true],
        ['cut, then applied to its end', [applied.cut, applied.done], false],
    ])('an installation %s is read from the lines of the engine', (_, lines, isLeft) => {
        // Given - the answer of the engine
        const read = linesOf({ damaged: [], lines }) ?? [];

        // Then - every line is read, and a setup is left only when the last one was cut
        expect(read).toHaveLength(lines.length);
        expect(isUnfinished(read, { id: 'dev', name: 'dev' })).toBe(isLeft);
    });

    test('an act a machine asked is said as its own, by the name it had then', () => {
        // Given - a start dev asked, and a delete it was refused twelve times, as the engine answers them
        const by = { actor: 'machine', creation: 'dev@20261130T000000Z', machine: 'dev' };
        const at = '2026-12-13T03:00:00Z';
        const lines = [
            { ...by, at, call: 'machines.start', outcome: 'done', target: 'tmp-build' },
            {
                ...by,
                at,
                call: 'machines.delete',
                failure: 'engine.scope-missing',
                needs: 'machines:manage',
                outcome: 'refused',
                target: 'lab',
                times: 12,
            },
            { ...by, at, call: 'machines.list', outcome: 'refused' },
        ];

        // When - the window reads them
        const read = linesOf({ damaged: [], lines }) ?? [];

        // Then - each names dev, and the second what it lacked
        const said = read.map((one) => description(one));
        expect(said[0]).toBe('Machine dev started tmp-build');
        expect(said[1]).toBe(
            'Machine dev could not delete lab. It may not create or delete machines.',
        );
        expect(said[2]).toMatch(/^Machine dev could not run machines\.list/u);
        expect(read[1]?.asker).toStrictEqual({
            creation: by.creation,
            name: 'dev',
            needs: 'machines:manage',
            times: 12,
        });
    });

    test.each([
        ['engine.protected', 'It is protected from other machines'],
        ['engine.not-its-own', 'A machine does this only to those it made'],
        ['machine.over-mac', 'It asked for more than this Mac has'],
        ['engine.on-itself', 'No machine does this to itself'],
        ['engine.mac-only', 'Only a person can do this'],
        ['engine.holds-secret', 'It holds a secret'],
        ['engine.higher-scope', 'It may do more than the one that asked'],
    ])('a machine refused with %s has why in its line', (failure, why) => {
        // Given - a delete dev was refused, and not for what it may do
        const kept = {
            actor: 'machine',
            at: '2026-12-13T03:00:00Z',
            call: 'machines.delete',
            failure,
            machine: 'dev',
            outcome: 'refused',
            target: 'lab',
        };

        // When - the window reads it
        const said = (linesOf({ damaged: [], lines: [kept] }) ?? []).map((one) => description(one));

        // Then - one sentence says the act, the next why
        expect(said).toStrictEqual([`Machine dev could not delete lab. ${why}.`]);
    });

    test('a line a machine asked that kept no name is said of a machine, never of the owner', () => {
        // Given - an act and a refusal of a machine nobody named
        const by = { actor: 'machine', at: '2026-12-31T09:00:00Z', target: 'lab' };
        const lines = [
            { ...by, call: 'machines.start', outcome: 'done' },
            { ...by, call: 'machines.delete', outcome: 'refused' },
        ];

        // When - the window reads them
        const said = (linesOf({ damaged: [], lines }) ?? []).map((one) => description(one));

        // Then - each is a machine's
        expect(said).toStrictEqual(['A machine started lab', 'A machine could not delete lab']);
    });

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

    test.each([
        ['accounts.cancelled', 'dev', ['Cancelled the sign-in to GitHub on dev']],
        ['engine.cancelled-running', 'dev', ['Cancelled the sign-in to GitHub on dev']],
        [
            'accounts.cancelled',
            'books',
            ['Cancelled the sign-in on dev', 'Cancelled the sign-in to GitHub on books'],
        ],
        [
            'accounts.not-ended',
            'dev',
            [
                'Cancelled the sign-in on dev',
                'Could not sign in to GitHub on dev. The sign-in was cancelled.',
            ],
        ],
    ])('a sign-in that ended by %s on %s is said as %o', (failure, target, said) => {
        // Given - a person who cancelled the sign-in of dev
        const engine = holding();
        const store = storeOf({ timer: clock(), transport: engine.transport });
        const lines = heard(journalOf(store));
        const answer = { lines: cancelledOn(target, failure) };
        engine.of('journal.show')[0]?.tell(line({ answer }));

        // Then - one line for a cancel, and a failure only where its end is not known
        const told = servedOf(valueOf(last(lines))) ?? [];
        expect(told.map((one) => description(one))).toStrictEqual(said);
    });
});
