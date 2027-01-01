import { missing, scopeMissing } from '@spwn/core/engine/engine/contract/scoped';
import type { Gated } from '@spwn/core/engine/engine/contract/scoped';
import { realKernel } from '@spwn/core/engine/system';
import type { Handler } from '@spwn/core/kernel/call/call';
import { callingAs } from '@spwn/core/kernel/call/caller';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { inProcess } from '@spwn/core/kernel/record/process';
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
function serving(gated?: Gated, work = async (): Promise<object> => await Promise.resolve({})) {
    const journal = journalOf(inProcess(), () => noon);
    const keep: Keep = async (...ended) => {
        await journal.keep(...ended);
    };
    const all = declared(kernel).map((handler): Handler => ({
        invoke: work,
        meta: () => handler.meta(),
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

// value: a gate that refuses dev for the scope it lacks.
const lacking: Gated = (handler, _tell, refused) => ({
    invoke: async (context, raw) => {
        const why = scopeMissing.of(missing('machines delete', 'dev', 'machines:manage'));
        await refused?.(context, handler.meta(), raw, why);
        throw why;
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
            { actor: 'machine', creation: dev.creation, says: 'dev started lab' },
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
                says: 'dev could not delete lab: it needs machines:manage',
                target: 'lab',
            },
        ]);
    });
});
