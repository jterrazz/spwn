import { channels } from '@spwn/core/engine/engine';
import { missing, notItsOwn, scopeMissing } from '@spwn/core/engine/engine/contract/scoped';
import type { Gated } from '@spwn/core/engine/engine/contract/scoped';
import { realKernel } from '@spwn/core/engine/system';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { callingAs } from '@spwn/core/kernel/call/caller';
import { compare, greet } from '@spwn/core/kernel/channel/channel';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
import { wire } from '@spwn/core/kernel/schema/schema';
import { compose as journalOf } from '@spwn/primitives/journal';

import { kept } from '../../../__tests__/support/ground.ts';
import { found } from '../../../__tests__/support/lasting.ts';
import { settled } from '../../../__tests__/support/specimens.ts';
import { declared } from '../../../declared.ts';
import type { Keep } from '../../../ended.ts';
import { guarded, One } from '../../../guarded.ts';
import { lined } from '../../../lined.ts';
import { Operations } from '../../../operations.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

const dev = { creation: 'dev@20261130T000000Z', id: 'dev', name: 'dev' };
const asked = given(callingAs(background(), dev));
const open: Gated = (handler) => handler;
const noon = new Date('2026-11-30T12:00:00Z');

type Lines = readonly Readonly<Record<string, unknown>>[];

const isShown = (answer: unknown): answer is { readonly lines: Lines } =>
    typeof answer === 'object' && answer !== null && 'lines' in answer;

// value: every call the program declares, each answering at once in place of its work, as the engine serves them, and
// what its journal shows.
function serving(
    gated?: Gated,
    work = async (): Promise<object> => await Promise.resolve({}),
    metaOf = (meta: Meta): Meta => meta,
) {
    const journal = journalOf(inProcess(), () => noon);
    const keep: Keep = async (...ended) => {
        await journal.keep(...ended);
    };
    const all = declared(kernel).map((handler): Handler => ({
        invoke: work,
        meta: () => metaOf(handler.meta()),
    }));
    const calls = guarded(new One(), background(), {
        calls: all,
        gated,
        keep,
        log: kept(),
        now: () => 0,
        operations: new Operations({ now: () => 0 }),
    });
    const show = async (): Promise<Lines> => {
        const read = found(journal.calls, 'journal.show');
        const answer = await read.invoke(background(), '{}');
        if (!isShown(answer)) {
            throw new Error('the journal shows no lines');
        }
        return answer.lines;
    };
    return { calls, show };
}

async function askedBy(context: Context, calls: readonly Handler[]): Promise<void> {
    for (const one of calls) {
        await settled(one.invoke(context, '{"id":"none"}'));
    }
}

const names = (lines: Lines) => lines.map((line) => String(line.call)).toSorted();

// value: what the Journal answered before machines had lines of their own.
const { integer, list, sometimes, text, words } = wire;
const rules = words('difference', 'security', 'old-benches', 'disk', 'accounts', 'images');
const actors = words('you', 'upkeep', 'need-fix');
const lineBefore = wire.document('Line', {
    actor: sometimes(actors),
    rule: sometimes(rules),
    took: sometimes(integer()),
    at: text(),
    call: text(),
    outcome: words('done', 'refused', 'failed'),
    failure: sometimes(text()),
    sentence: sometimes(text()),
    target: sometimes(text()),
    part: sometimes(text()),
    output: sometimes(text()),
});
const shownBefore = wire.document('Shown', { lines: list(lineBefore), damaged: list(text()) });

// value: a gate that refuses dev for the scope it lacks.
const lacking: Gated = (handler, _tell, refused) => ({
    invoke: async (context, raw) => {
        const why = scopeMissing.of(missing('machines delete', 'dev', 'machines:manage'));
        await refused?.(context, handler.meta(), raw, why);
        throw why;
    },
    meta: () => handler.meta(),
});

// value: a gate that refuses dev the one it did not make, desk.
const own: Gated = (handler, _tell, refused) => ({
    invoke: async (context, raw) => {
        if (raw.includes('desk')) {
            const why = notItsOwn.of('machines delete desk');
            await refused?.(context, handler.meta(), raw, why);
            throw why;
        }
        return await handler.invoke(context, raw);
    },
    meta: () => handler.meta(),
});

describe('askers', () => {
    test('every act of the program a machine asks is a line of that machine, and none is its owner’s', async () => {
        // Given - every call, behind a gate that lets dev ask each
        const { calls, show } = serving(open);

        // When - dev asks them all
        await askedBy(asked, calls);

        // Then - each act left its line, and every line is dev's
        const lines = await show();
        const acts = calls.filter((one) => lined(one.meta())).map((one) => one.meta().name);
        expect(names(lines)).toStrictEqual(acts.toSorted());
        expect(acts.length).toBeGreaterThan(30);
        expect(
            lines.filter((one) => one.actor !== 'machine' || one.creation !== dev.creation),
        ).toStrictEqual([]);
    });

    test('every call of the program refused to a machine is one line of that machine, a read as well', async () => {
        // Given - every call, behind no gate, which refuses each machine
        const { calls, show } = serving();

        // When - dev asks them all twice
        await askedBy(asked, calls);
        await askedBy(asked, calls);

        // Then - each is one line of dev, counted
        const lines = await show();
        expect(names(lines)).toStrictEqual(calls.map((one) => one.meta().name).toSorted());
        expect(
            lines.filter(
                (one) =>
                    one.actor !== 'machine' ||
                    one.creation !== dev.creation ||
                    one.failure !== 'engine.mac-only' ||
                    one.times !== 2,
            ),
        ).toStrictEqual([]);
    });

    test('the owner’s acts are lines of his, as before', async () => {
        // Given - every call
        const { calls, show } = serving(open);

        // When - the owner asks them all
        await askedBy(given(background()), calls);

        // Then - none says a machine
        const lines = await show();
        expect(new Set(lines.map((one) => one.actor))).toStrictEqual(new Set(['you', 'need-fix']));
        expect(lines.filter((one) => 'creation' in one || 'says' in one)).toStrictEqual([]);
    });

    test('an act that outlives the request of its machine is still a line of that machine', async () => {
        // Given - a start whose asker goes while it works
        const [going, leave] = withCancel(asked);
        const { calls, show } = serving(open, async () => {
            leave();
            return await Promise.resolve({});
        });

        // When - it ends
        await settled(found(calls, 'machines.start').invoke(going, '{"name":"lab"}'));

        // Then - its line is dev's
        await expect(show()).resolves.toMatchObject([
            { actor: 'machine', creation: dev.creation, says: 'machine dev started lab' },
        ]);
    });

    test('a refused call says the scope that was missing and the machine it was on', async () => {
        // Given - a gate that refuses dev for the scope it lacks
        const { calls, show } = serving(lacking);

        // When - it asks to delete lab
        await settled(found(calls, 'machines.delete').invoke(asked, '{"name":"lab"}'));

        // Then - the line says it plainly
        await expect(show()).resolves.toMatchObject([
            {
                needs: 'machines:manage',
                says: 'machine dev could not delete lab: it needs machines:manage',
                target: 'lab',
            },
        ]);
    });

    test('what a machine does to one it made, and the act on another’s it is refused, both name it', async () => {
        // Given - a gate that lets dev act on lab, which it made, and never on desk
        const { calls, show } = serving(own);

        // When - it makes lab, stops it and deletes it, then deletes desk
        await settled(
            found(calls, 'machines.create').invoke(asked, '{"image":"base","name":"lab"}'),
        );
        await settled(found(calls, 'machines.stop').invoke(asked, '{"machine":"lab"}'));
        for (const name of ['lab', 'desk']) {
            const raw = `{"name":"${name}","seen":"0123456789abcdef"}`;
            await settled(found(calls, 'machines.delete').invoke(asked, raw));
        }

        // Then - each is a line of dev, the refused one with why
        const lines = await show();
        expect(lines.map((one) => one.creation)).toStrictEqual(lines.map(() => dev.creation));
        expect(lines.map((one) => [one.says, one.failure])).toStrictEqual([
            ['machine dev created a machine', undefined],
            ['machine dev stopped lab', undefined],
            ['machine dev deleted lab', undefined],
            ['machine dev could not delete desk', 'engine.not-its-own'],
        ]);
    });

    test.each([
        ['names a secret', true, ['lab']],
        ['is on several machines', false, ['lab', 'web']],
    ])('a refused call that %s is kept without a target', async (_, secret, on) => {
        // Given - a delete declared so, behind a gate that refuses dev
        const { calls, show } = serving(lacking, undefined, (meta) =>
            meta.name === 'machines.delete' && typeof meta.scope === 'object'
                ? { ...meta, ...(secret ? { secret } : {}), scope: { ...meta.scope, on: () => on } }
                : meta,
        );

        // When - dev asks it
        await settled(found(calls, 'machines.delete').invoke(asked, '{"name":"lab"}'));

        // Then - the line is there and names none
        const [line] = await show();
        expect(line).toMatchObject({ creation: dev.creation, needs: 'machines:manage' });
        expect(line).not.toHaveProperty('target');
    });

    test('a Mac on the Spwn before this one loses the Journal of this Mac alone, and never misreads it', () => {
        // Given - every channel of this build, and the same with the Journal as it was before machines had lines
        const calls = declared(kernel);
        const older = calls.map((handler) => {
            const meta = handler.meta();
            return meta.name === 'journal.show'
                ? { ...handler, meta: () => ({ ...meta, answers: shownBefore }) }
                : handler;
        });

        // When - the two meet
        const before = greet({ commit: '', version: '0.24.0' }, channels(older));
        const verdict = compare(greet({ commit: '', version: '0.25.0' }, channels(calls)), before);

        // Then - the older Journal is the one that shipped, the link is open, and the Journal alone is off
        expect(before.channels.get('journal')).toMatch(/^sha256:2dbe407dda5135ba/u);
        expect(verdict.open()).toBe(true);
        expect(verdict.channels.filter((one) => one.state !== 'on')).toStrictEqual([
            { because: '', channel: 'journal', state: 'differs' },
        ]);
    });
});
