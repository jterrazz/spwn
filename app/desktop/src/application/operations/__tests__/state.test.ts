import { describe, expect, test } from 'vitest';

import {
    heard,
    making,
    measured,
    NO_OPERATIONS,
    notMade,
    onPage,
    placeOf,
    running,
    shown,
    standing,
    whyOf,
} from '../state.ts';
import type { Operation, Operations } from '../state.ts';

const PLACES = { images: 'around/images', overview: 'machine/overview' } as const;

function made(name: string, state: string, id = `op-${name}`): Operation {
    return {
        by: 'owner',
        call: 'machines.create',
        cancellable: true,
        id,
        label: `Making ${name}`,
        started: 1000,
        state,
        steps: [],
        target: { kind: 'machine', name },
    };
}

const FETCH: Operation = {
    by: 'owner',
    call: 'images.update',
    cancellable: true,
    id: 'op-fetch',
    label: 'Fetching ubuntu',
    started: 900,
    state: 'running',
    steps: [
        {
            measure: { kind: 'percent', size: 3, value: 40 },
            name: 'fetch ubuntu',
            state: 'running',
        },
    ],
    target: { kind: 'image', name: 'ubuntu' },
};

function fed(...operations: readonly Operation[]): Operations {
    let held = NO_OPERATIONS;
    for (const operation of operations) {
        held = heard(held, { kind: 'changed', operation });
    }
    return held;
}

describe('state', () => {
    test('a list replaces what is held, and a change replaces the operation of its id or comes last', () => {
        // Given - a list of one fetch, then a make told running and then told again done
        const listed = heard(NO_OPERATIONS, { kind: 'listed', operations: [FETCH] });
        const told = heard(heard(listed, { kind: 'changed', operation: made('web', 'running') }), {
            kind: 'changed',
            operation: made('web', 'done'),
        });

        // Then - the fetch first, the make once, done, and kept as ended in this session
        expect(told.all.map((one) => `${one.id}:${one.state}`)).toStrictEqual([
            'op-fetch:running',
            'op-web:done',
        ]);
        expect([...told.ended]).toStrictEqual(['op-web']);
    });

    // invariant: LA-L4 finding 3: after an engine restart the list is the engine's word, so nothing held before it
    // invariant: stays running and counted.
    test('a list told over held operations replaces them whole', () => {
        // Given - a make and a fetch held running
        const held = fed(made('web', 'running'), FETCH);

        // When - the engine lists only the make, interrupted
        const listed = heard(held, { kind: 'listed', operations: [made('web', 'interrupted')] });

        // Then - the make alone is held, interrupted, and nothing runs
        expect([
            listed.all.map((one) => `${one.id}:${one.state}`),
            running(listed).length,
        ]).toStrictEqual([['op-web:interrupted'], 0]);
    });

    test('the name the owner typed for a make is kept by its id', () => {
        // Given - a make of dev-linux-2 the owner typed as dev_linux
        const named = heard(fed(made('dev-linux-2', 'running')), {
            id: 'op-dev-linux-2',
            kind: 'named',
            name: 'dev_linux',
        });

        // Then - the name is held by the operation's id
        expect([...named.named]).toStrictEqual([['op-dev-linux-2', 'dev_linux']]);
    });

    test('a make that ended without its machine says Not made, with why', () => {
        // Given - a make of web that failed, and one that was interrupted
        const [failed, interrupted] = [made('web', 'failed'), made('web', 'interrupted')];

        // Then - the engine's words, where they are when unheard, and the restart that stopped one
        expect([
            notMade(failed, 'the image could not be fetched', 'Spwn'),
            notMade(failed, undefined, 'Spwn'),
            notMade(interrupted, undefined, 'Spwn'),
        ]).toStrictEqual([
            'Not made: the image could not be fetched',
            'Not made: the journal says why',
            'Not made: Spwn restarted while it was being made',
        ]);
    });

    // invariant: a restart that stopped an operation is said of the app the window is drawn in, by the name its
    // channel's build gives it: the release's Spwn, next's Spwn Next (plan amendment 191).
    test.each(['Spwn', 'Spwn Next'])(
        '%s: an operation stopped by a restart names the app that restarted',
        (app) => {
            // Given - a make of web that was interrupted
            const interrupted = made('web', 'interrupted');

            // Then - its row and its progress name the app
            expect([
                notMade(interrupted, undefined, app),
                standing(interrupted, undefined, app),
            ]).toStrictEqual([
                `Not made: ${app} restarted while it was being made`,
                `Stopped when ${app} restarted`,
            ]);
        },
    );

    test('an operation told running after it ended never undoes its end', () => {
        // Given - a make that ended failed, then a late line of it running
        const late = heard(fed(made('web', 'failed')), {
            kind: 'changed',
            operation: made('web', 'running'),
        });

        // Then - it stays failed
        expect(late.all.map((one) => one.state)).toStrictEqual(['failed']);
    });

    test('the tray lists the operations running and the ones that ended while watched, none dismissed', () => {
        // Given - a fetch listed and running, a make that ended while watched, then dismissed, and one listed ended
        const ended = { ...made('old', 'done'), id: 'op-old' };
        const listed = heard(NO_OPERATIONS, { kind: 'listed', operations: [ended, FETCH] });
        const watched = heard(listed, { kind: 'changed', operation: made('web', 'done') });
        const dismissed = heard(watched, { id: 'op-web', kind: 'dismissed' });

        // Then - the running fetch and the make; once dismissed, the fetch alone; the one listed ended is not shown
        expect([
            shown(watched).map((one) => one.id),
            shown(dismissed).map((one) => one.id),
            running(watched).map((one) => one.id),
        ]).toStrictEqual([['op-fetch', 'op-web'], ['op-fetch'], ['op-fetch']]);
    });

    test('a machine being made is drawn while it runs and while it failed, until dismissed, and leaves once done', () => {
        // Given - three makes: running, failed, done
        const all = fed(made('web', 'running'), made('lab', 'failed'), made('dev', 'done'));

        // Then - web and lab are being made; lab no more once dismissed
        expect(making(all).map((one) => one.target.name)).toStrictEqual(['web', 'lab']);
        expect(
            making(heard(all, { id: 'op-lab', kind: 'dismissed' })).map((one) => one.target.name),
        ).toStrictEqual(['web']);
    });

    // invariant: LA-L4B read finding 1: a claimed id is given back once its record is gone, so a later make of the same
    // invariant: machine stands for it, and an earlier make that failed draws nothing once a later one is done.
    test('a later make of a machine replaces an earlier one that failed, so a done make draws nothing', () => {
        // Given - the engine lists a make of dev that failed, then a later make of dev, done
        const listed = heard(NO_OPERATIONS, {
            kind: 'listed',
            operations: [made('dev', 'failed', 'op-old'), made('dev', 'done', 'op-new')],
        });

        // When - a later make of web fails after one of web was done
        const again = fed(made('web', 'done', 'op-web-old'), made('web', 'failed', 'op-web-new'));

        // Then - dev is not being made; web is, by its later make
        expect([
            making(listed).map((one) => one.id),
            making(again).map((one) => one.id),
        ]).toStrictEqual([[], ['op-web-new']]);
    });

    // invariant: LA-L4 read finding 5: a make waiting for the turn is told before its claim named its machine: the tray
    // invariant: counts and lists it, with its Cancel, no row draws it, and one refused at its claim, told failed with
    // invariant: no machine named, is forgotten, since its asker heard why in its sheet; one cancelled stays listed.
    test('a make told before its claim named its machine is counted, drawn on no row, and forgotten once refused', () => {
        // Given - a make queued with no machine named, then the same refused, and another cancelled
        const queued = fed(made('', 'queued', 'op-q'));
        const refused = heard(queued, { kind: 'changed', operation: made('', 'failed', 'op-q') });
        const cancelled = heard(queued, {
            kind: 'changed',
            operation: made('', 'cancelled', 'op-q'),
        });

        // Then - counted, listed and on no row while queued; gone once refused; listed ended once cancelled
        expect([
            running(queued).map((one) => one.id),
            shown(queued).map((one) => one.id),
            making(queued),
            refused.all,
            shown(refused),
            shown(cancelled).map((one) => `${one.id}:${one.state}`),
        ]).toStrictEqual([['op-q'], ['op-q'], [], [], [], ['op-q:cancelled']]);
    });

    test('an operation is placed on its target’s page and below it, a fetch on Images, a make on the Overview too', () => {
        // Given - a make of web and a fetch of ubuntu, both running
        const all = fed(made('web', 'running'), FETCH);
        const ids = (page: string): readonly string[] =>
            onPage(all, page, PLACES).map((one) => one.id);

        // Then - each page draws its own
        expect([
            placeOf(FETCH, PLACES.images),
            ids('machine/web'),
            ids('machine/web/ports'),
            ids('machine/webby'),
            ids('around/images'),
            ids('machine/overview'),
            ids('around/settings'),
        ]).toStrictEqual([
            'around/images',
            ['op-web'],
            ['op-web'],
            [],
            ['op-fetch'],
            ['op-web'],
            [],
        ]);
    });

    test('where an operation stands is said in words: its step of its steps, its wait, and how it ended', () => {
        // Given - a running operation of three steps at its second, and each ending
        const stepped: Operation = {
            ...made('web', 'running'),
            steps: [
                { name: 'fetch', state: 'done' },
                { name: 'make', state: 'running' },
                { name: 'start', state: 'waits' },
            ],
        };

        // Then - its place in its steps, and the window's words for every other state
        expect([
            standing(stepped, undefined, 'Spwn'),
            standing(made('web', 'running'), undefined, 'Spwn'),
            standing(made('web', 'queued'), undefined, 'Spwn'),
            standing(made('web', 'interrupted'), undefined, 'Spwn'),
            standing(made('web', 'failed'), undefined, 'Spwn'),
            standing(made('web', 'failed'), 'the name web is taken', 'Spwn'),
        ]).toStrictEqual([
            'Step 2 of 3',
            'Running',
            'Waiting for its turn',
            'Stopped when Spwn restarted',
            'It failed: the journal says why',
            'It failed: the name web is taken',
        ]);
    });

    test('a share is measured only from what the source gave: a percent, bytes of a total, a count; never a guess', () => {
        // Given - a step measured by each kind, bytes of no known total, a step with no measure, and no step
        const steps = [
            { measure: { kind: 'percent', value: 42 }, name: 'fetch', state: 'running' },
            { measure: { done: 1, kind: 'bytes', total: 4 }, name: 'copy', state: 'running' },
            { measure: { done: 2, kind: 'count', total: 8 }, name: 'plan', state: 'running' },
            { measure: { done: 9, kind: 'bytes' }, name: 'copy', state: 'running' },
            { name: 'make', state: 'running' },
            undefined,
        ] as const;

        // Then - each measure gives its share, and the others none
        expect(steps.map((step) => measured(step))).toStrictEqual([
            42,
            25,
            25,
            undefined,
            undefined,
            undefined,
        ]);
    });

    test("a failure's words are the ones this window heard, else the ones the engine kept with the operation, else none", () => {
        // Given - a make that failed with the engine's words kept, one whose asking heard its own, and one with none
        const kept = { ...made('dev', 'failed'), said: 'no image of that name: ubuntu-24.04' };
        const asked = { ...made('lab', 'failed'), said: 'no image of that name: lab' };
        const bare = made('web', 'failed');
        const held = heard(fed(kept, asked, bare), {
            id: asked.id,
            kind: 'failed',
            why: 'this name is taken: lab',
        });

        // Then - each says the words it has, and the one with none leaves its row to say where they are
        expect([
            whyOf(held, kept.id),
            whyOf(held, asked.id),
            whyOf(held, bare.id),
            notMade(kept, whyOf(held, kept.id), 'Spwn'),
        ]).toStrictEqual([
            'no image of that name: ubuntu-24.04',
            'this name is taken: lab',
            undefined,
            'Not made: no image of that name: ubuntu-24.04',
        ]);
    });
});
