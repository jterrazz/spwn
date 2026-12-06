import { describe, expect, test } from 'vitest';

import {
    heard,
    making,
    measured,
    NO_OPERATIONS,
    onPage,
    operationOf,
    placeOf,
    running,
    shown,
    standing,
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
    steps: [{ measure: { kind: 'percent', size: 3, value: 40 }, name: 'fetch ubuntu', state: 'running' }],
    target: { kind: 'image', name: 'ubuntu' },
};

function fed(...operations: readonly Operation[]): Operations {
    return operations.reduce(
        (held, operation) => heard(held, { kind: 'changed', operation }),
        NO_OPERATIONS,
    );
}

describe('operations state', () => {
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
        ]).toStrictEqual(['around/images', ['op-web'], ['op-web'], [], ['op-fetch'], ['op-web'], []]);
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
            standing(stepped),
            standing(made('web', 'running')),
            standing(made('web', 'queued')),
            standing(made('web', 'interrupted')),
            standing(made('web', 'failed')),
            standing(made('web', 'failed'), 'the name web is taken'),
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
        // Then - each measure gives its share, and a step with none, or bytes of no known total, gives none
        expect([
            measured({ measure: { kind: 'percent', value: 42 }, name: 'fetch', state: 'running' }),
            measured({ measure: { done: 1, kind: 'bytes', total: 4 }, name: 'copy', state: 'running' }),
            measured({ measure: { done: 2, kind: 'count', total: 8 }, name: 'plan', state: 'running' }),
            measured({ measure: { done: 9, kind: 'bytes' }, name: 'copy', state: 'running' }),
            measured({ name: 'make', state: 'running' }),
            measured(undefined),
        ]).toStrictEqual([42, 25, 25, undefined, undefined, undefined]);
    });

    test('an operation is read from the feed field by field, and a line missing a field it must hold is none', () => {
        // Given - the engine's line of a fetch, and two that lack what an operation must hold
        const line: unknown = JSON.parse(
            '{"by":"owner","call":"images.update","cancellable":true,"id":"0f","label":"Fetching ubuntu","started":5,"state":"running","steps":[{"measure":{"kind":"percent","size":3100000000,"value":4},"name":"fetch ubuntu","state":"running"}],"target":{"kind":"image","name":"ubuntu"},"extra":1}',
        );

        // Then - read whole, the field it does not know passed over, and the two others refused
        expect(operationOf(line)).toStrictEqual({
            by: 'owner',
            call: 'images.update',
            cancellable: true,
            id: '0f',
            label: 'Fetching ubuntu',
            started: 5,
            state: 'running',
            steps: [
                {
                    measure: { kind: 'percent', size: 3_100_000_000, value: 4 },
                    name: 'fetch ubuntu',
                    state: 'running',
                },
            ],
            target: { kind: 'image', name: 'ubuntu' },
        });
        expect([
            operationOf({ id: '0f' }),
            operationOf({ ...FETCH, steps: [{ name: 1 }] }),
        ]).toStrictEqual([undefined, undefined]);
    });
});
