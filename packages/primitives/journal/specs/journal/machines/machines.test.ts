import { callingAs } from '@spwn/core/kernel/call/caller';
import { managerOutput, recording, recordTarget } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import {
    before,
    brokeAct,
    clocked,
    context,
    noon,
    refusedAct,
} from '../../../__tests__/journal/acts.ts';
import type { Journal } from '../../../composition.ts';
import {
    askedLines,
    days,
    lines,
    machineActs,
    machineRefusals,
} from '../../../contract/journal.ts';

const dev = { creation: 'dev@20261130T000000Z', id: 'dev', name: 'dev' };
const start = 'machines.start';
const remove = 'machines.delete';

// value: a call about a machine, as the engine hands it to the journal, asked by a machine or by the owner.
function about(target: string, call: string, asker?: typeof dev): Context {
    const act = recording(asker === undefined ? context : callingAs(context, asker), call);
    recordTarget(act, call, target);
    return act;
}

type Lines = readonly Readonly<Record<string, unknown>>[];

const isShown = (answer: unknown): answer is { readonly lines: Lines } =>
    typeof answer === 'object' && answer !== null && 'lines' in answer;

async function shown(journal: Journal): Promise<Lines> {
    const show = journal.calls.find((one) => one.meta().name === 'journal.show');
    const answer = await show?.invoke(context, '{}');
    if (!isShown(answer)) {
        throw new Error('the journal shows no lines');
    }
    return answer.lines;
}

const sayings = (read: Lines): readonly string[] => read.map(({ says }) => String(says)).toSorted();

const owner = { actor: 'you', took: 5 } as const;

describe('machines', () => {
    test('an act a machine asked is its own, whatever actor is handed with it', async () => {
        // Given - the same start, asked by dev and by the owner
        const { journal } = clocked();

        // When - each is kept as the engine keeps it
        await journal.keep(about('tmp-build', start, dev), start, undefined, owner);
        await journal.keep(about('lab', start), start, undefined, owner);

        // Then - the first is dev's, in plain words, and the owner's is as it always was
        const at = '2026-11-30T12:00:00Z';
        await expect(shown(journal)).resolves.toStrictEqual([
            { actor: 'you', at, call: start, outcome: 'done', target: 'lab', took: 5 },
            {
                actor: 'machine',
                at,
                call: start,
                creation: dev.creation,
                machine: 'dev',
                outcome: 'done',
                says: 'dev started tmp-build',
                target: 'tmp-build',
                took: 5,
            },
        ]);
    });

    test('a machine renamed or made again changes no past line', async () => {
        // Given - dev, then dev under another name, then another machine named dev
        const { at, journal } = clocked();
        const askers = [
            dev,
            { ...dev, name: 'build' },
            { creation: 'dev-2@20261201T000000Z', id: 'dev-2', name: 'dev' },
        ];

        // When - each starts lab
        for (const [turn, asker] of askers.entries()) {
            at(before(10 - turn));
            await journal.keep(about('lab', start, asker), start, undefined, owner);
        }

        // Then - each line has the name of its moment and the one machine it was
        const read = await shown(journal);
        expect(read.map(({ creation, says }) => [creation, says])).toStrictEqual([
            [dev.creation, 'dev started lab'],
            [dev.creation, 'build started lab'],
            ['dev-2@20261201T000000Z', 'dev started lab'],
        ]);
    });

    test('a machine refused again and again is one counted line', async () => {
        // Given - dev, which lacks the scope of a delete
        const { at, journal, shelf } = clocked();
        const lacks = { ...owner, needs: 'machines:manage' };

        // When - it asks three times
        for (const minutes of [3, 2, 1]) {
            at(before(minutes));
            await journal.keep(about('lab', remove, dev), remove, refusedAct.of('lab'), lacks);
        }

        // Then - one line counts them, and says what it lacked and when it began
        await expect(shown(journal)).resolves.toMatchObject([
            {
                at: '2026-11-30T11:59:00Z',
                first: '2026-11-30T11:57:00Z',
                needs: 'machines:manage',
                says: 'dev could not delete lab, 3 times: it needs machines:manage',
                times: 3,
            },
        ]);
        await expect(shelf.list(context, askedLines.name)).resolves.toHaveLength(1);
    });

    test('a count over several targets names none, and another day, reason or machine is another line', async () => {
        // Given - dev refused on lab then on web, and then one thing changed at a time
        const { at, journal } = clocked();
        const other = { creation: 'web@20261130T000000Z', id: 'web', name: 'web' };
        const refuse = async (target: string, asker = dev, why = refusedAct) => {
            await journal.keep(about(target, remove, asker), remove, why.of(target), owner);
        };
        at(before(24 * 60));
        await refuse('lab');
        at(noon);

        // When - it goes on today, and web asks too
        await refuse('lab');
        await refuse('web');
        await refuse('lab', other);
        await journal.keep(about('lab', remove, dev), remove, brokeAct.of('lab'), owner);

        // Then - each has its line
        const read = await shown(journal);
        expect(sayings(read)).toStrictEqual([
            'dev could not delete a machine, 2 times',
            'dev could not delete lab',
            'dev could not delete lab',
            'web could not delete lab',
        ]);
    });

    test('no line of a machine pushes out one of the owner, and each kind has its bound', async () => {
        // Given - a line of the owner, and more rows of machines than are kept
        const { journal, shelf } = clocked();
        await journal.keep(about('lab', start), start, undefined, owner);
        const day = noon.toISOString().slice(0, 10);
        const blank = new TextEncoder().encode('{}');
        const put = async (key: string) => {
            await shelf.put(context, askedLines.name, key, blank);
        };
        for (let at = 0; at < machineActs + 5; at += 1) {
            await put(`${day}T11:00:00.000000000Z/${String(at).padStart(6, '0')}`);
        }
        for (let at = 0; at < machineRefusals + 5; at += 1) {
            await put(`refused/${day}/dev@1/call-${String(at).padStart(6, '0')}`);
        }
        await put(
            `refused/${before((days + 1) * 24 * 60)
                .toISOString()
                .slice(0, 10)}/dev@1/old`,
        );

        // When - dev asks once more, by the first append of a process
        await journal.keep(about('lab', start, dev), start, undefined, owner);

        // Then - each kind is at its bound, and the owner's line stands
        const rows = await shelf.list(context, askedLines.name);
        const keys = rows.map((row) => row.key);
        const refusals = keys.filter((key) => key.startsWith('refused/'));
        expect([keys.length - refusals.length, refusals.length]).toStrictEqual([
            machineActs,
            machineRefusals,
        ]);
        expect(refusals.some((key) => key.endsWith('/old'))).toBe(false);
        await expect(shelf.list(context, lines.name)).resolves.toHaveLength(1);
    });

    test('a line holds no word of the machine but a clean target', async () => {
        // Given - targets, a name and an output that are unsafe to repeat
        const { journal, shelf } = clocked();
        const unsafe = { ...dev, name: 'dev\u202E' };

        // When - dev is refused on each, and an act of its own prints
        for (const target of ['a\nb', 'x'.repeat(65), `ghp_${'a'.repeat(40)}`]) {
            await journal.keep(about(target, remove, unsafe), remove, refusedAct.of(target), owner);
        }
        const act = about('lab', start, unsafe);
        managerOutput(act, { output: 'printed inside' });
        await journal.keep(act, start, undefined, owner);

        // Then - neither is written, and the machine is named by its id
        const rows = await shelf.list(context, askedLines.name);
        const text = rows.map((row) => new TextDecoder().decode(row.document)).join('\n');
        expect(text).not.toMatch(/a\\nb|xxx|ghp_|printed|\u202E/u);
        const read = await shown(journal);
        expect(sayings(read)).toStrictEqual([
            'dev could not delete a machine, 3 times',
            'dev started lab',
        ]);
    });

    test('lines of machines never make the journal too long to read', async () => {
        // Given - a line of the owner, then more rows of machines than one reply holds
        const { journal, shelf } = clocked();
        await journal.keep(about('lab', start), start, undefined, owner);
        const at = '2026-11-30T11:00:00Z';
        const machine = 'm'.repeat(64);
        const sentence = 's'.repeat(512);
        const row = {
            at,
            call: start,
            creation: dev.creation,
            machine,
            outcome: 'failed',
            sentence,
        };
        const document = new TextEncoder().encode(JSON.stringify({ kind: 'machine-line', ...row }));
        for (let turn = 0; turn < 9000; turn += 1) {
            await shelf.put(context, askedLines.name, `2026/${String(turn)}`, document);
        }

        // When - it is read
        const read = await shown(journal);

        // Then - it answers, with the owner's line and only the machine lines that fit
        expect(read.at(-1)).toMatchObject({ actor: 'you', target: 'lab' });
        expect(read.length).toBeGreaterThan(1000);
        expect(read.length).toBeLessThan(9000);
    });
});
