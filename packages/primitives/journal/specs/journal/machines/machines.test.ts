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

async function shown(journal: Journal, input = '{}'): Promise<Lines> {
    const show = journal.calls.find((one) => one.meta().name === 'journal.show');
    const answer = await show?.invoke(context, input);
    if (!isShown(answer)) {
        throw new Error('the journal shows no lines');
    }
    return answer.lines;
}

const sayings = (read: Lines): readonly string[] => read.map(({ says }) => String(says)).toSorted();

const secondsBefore = (seconds: number): string =>
    new Date(noon.getTime() - seconds * 1000).toISOString().replace('.000Z', 'Z');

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
                says: 'machine dev started tmp-build',
                target: 'tmp-build',
                took: 5,
            },
        ]);
    });

    test('a copy between two others names both, done, failed or cut, each on its own line', async () => {
        // Given - two machines of the longest names there are
        const { journal } = clocked();
        const copy = 'machines.cp';
        const ends = `${'a'.repeat(63)} to ${'b'.repeat(63)}`;

        // When - dev copies from one to the other, one breaks midway, then two are cut
        await journal.keep(about(ends, copy, dev), copy, undefined, owner);
        await journal.keep(about('box to lab', copy, dev), copy, brokeAct.of('x'), owner);
        const cut = { ...owner, begun: true };
        await journal.keep(about('box to lab', copy, dev), copy, refusedAct.of('x'), cut);
        await journal.keep(about('web to lab', copy, dev), copy, refusedAct.of('x'), cut);

        // Then - each says where from and where to, and its reason
        await expect(shown(journal)).resolves.toMatchObject([
            { says: `machine dev copied files from ${ends}`, target: ends },
            { failure: brokeAct.code, target: 'box to lab' },
            { failure: refusedAct.code, target: 'box to lab' },
            { failure: refusedAct.code, says: 'machine dev could not copy files from web to lab' },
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
            [dev.creation, 'machine dev started lab'],
            [dev.creation, 'machine build started lab'],
            ['dev-2@20261201T000000Z', 'machine dev started lab'],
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
                says: 'machine dev could not delete lab, 3 times: it needs machines:manage',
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
            'machine dev could not delete a machine, 2 times',
            'machine dev could not delete lab',
            'machine dev could not delete lab',
            'machine web could not delete lab',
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

        // Then - each kind is at its bound with its newest rows, and the owner's line stands
        const rows = await shelf.list(context, askedLines.name);
        const keys = rows.map((row) => row.key);
        const refusals = keys.filter((key) => key.startsWith('refused/'));
        expect([keys.length - refusals.length, refusals.length]).toStrictEqual([
            machineActs,
            machineRefusals,
        ]);
        const ends = [
            '/old',
            '/call-000000',
            '/call-001004',
            'T11:00:00.000000000Z/000000',
            'Z/002004',
        ];
        expect(ends.filter((end) => keys.some((key) => key.endsWith(end)))).toStrictEqual([
            '/call-001004',
            'Z/002004',
        ]);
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
            'machine dev could not delete a machine, 3 times',
            'machine dev started lab',
        ]);
    });

    test('lines of machines never make the journal too long to read', async () => {
        // Given - a line of the owner, then more rows of machines than one reply holds
        const { journal, shelf } = clocked();
        await journal.keep(about('lab', start), start, undefined, owner);
        const machine = 'm'.repeat(64);
        const sentence = 's'.repeat(512);
        const row = {
            call: start,
            creation: dev.creation,
            machine,
            outcome: 'failed',
            sentence,
        };
        for (let turn = 0; turn < 9000; turn += 1) {
            const at = secondsBefore(9000 - turn);
            const document = new TextEncoder().encode(
                JSON.stringify({ kind: 'machine-line', at, ...row }),
            );
            await shelf.put(context, askedLines.name, `2026/${String(turn)}`, document);
        }

        // When - it is read
        const read = await shown(journal);

        // Then - it answers, with the owner's line and only the newest machine lines that fit
        expect(read.at(-1)).toMatchObject({ actor: 'you', target: 'lab' });
        expect(read.length).toBeGreaterThan(1000);
        expect(read.length).toBeLessThan(9000);
        expect(read.at(-2)).toMatchObject({ at: secondsBefore(1) });
    });

    test('a count is of one machine under one name', async () => {
        // Given - dev refused, renamed and refused, then another machine named dev refused
        const { journal } = clocked();
        const askers = [
            dev,
            { ...dev, name: 'build' },
            { ...dev, creation: 'dev@20261201T000000Z' },
        ];

        // When - each asks to delete lab
        for (const asker of askers) {
            await journal.keep(about('lab', remove, asker), remove, refusedAct.of('lab'), owner);
        }

        // Then - none is counted with another
        const read = await shown(journal);
        expect(read.map(({ times }) => times)).toStrictEqual([1, 1, 1]);
        expect(sayings(read)).toStrictEqual([
            'machine build could not delete lab',
            'machine dev could not delete lab',
            'machine dev could not delete lab',
        ]);
    });

    test.each(['you', 'upkeep', 'The owner'])(
        'a machine named %s is still said as a machine',
        async (name) => {
            // Given - dev under the name of another actor
            const { journal } = clocked();

            // When - it starts lab
            await journal.keep(about('lab', start, { ...dev, name }), start, undefined, owner);

            // Then - its line says a machine did
            expect(sayings(await shown(journal))).toStrictEqual([`machine ${name} started lab`]);
        },
    );

    test.each([
        ['a noncharacter', '\uFFFE'],
        ['the last noncharacter', 'lab\uFFFF'],
        ['a letter no one assigned', 'lab\u0378'],
        ['a blank letter', '\u3164'],
        ['spaces alone', '\u00A0\u2003'],
        ['a lone accent', '\u0301'],
        ['what reads as a secret beside the rest of the line', 'token='],
    ])(
        'a target that is %s is left out, and the refusal and the act are kept',
        async (_, target) => {
            // Given - dev, which names it
            const { journal } = clocked();

            // When - it is refused on it twice, and one act of its own fails on it
            for (const turn of [1, 2]) {
                const why = refusedAct.of(String(turn));
                await journal.keep(about(target, remove, dev), remove, why, owner);
            }
            await journal.keep(about(target, start, dev), start, brokeAct.of('x'), owner);

            // Then - both are there, and name no target
            const read = await shown(journal);
            expect(read.map((line) => line.target)).toStrictEqual([undefined, undefined]);
            expect(sayings(read)).toStrictEqual([
                'machine dev could not delete a machine, 2 times',
                'machine dev could not start a machine',
            ]);
        },
    );

    test('a name nobody can read, or shaped as a secret, is never kept, and the line is', async () => {
        // Given - machines whose name is one, then whose id is one as well
        const { journal, shelf } = clocked();
        const secret = ['ghp', 'a1B2'.repeat(10)].join('_');
        const ids = [
            ['glpat', 'a1b2c3d4e5f6g7h8i9j0'].join('-'),
            ['xoxb', '123456789012', '123456789012', 'a1b2c3d4e5f6g7h8i9j0k1l2'].join('-'),
            ['sk', 'ant', 'api03', 'a1b2c3d4e5'.repeat(4)].join('-'),
        ];

        // When - each is refused a delete
        for (const name of [secret, '\u3164', 'build\uFFFF']) {
            const why = refusedAct.of('lab');
            await journal.keep(about('lab', remove, { ...dev, name }), remove, why, owner);
        }
        for (const id of ids) {
            const asker = { creation: `${id}@20261130T000000Z`, id, name: id };
            await journal.keep(about('lab', remove, asker), remove, refusedAct.of('lab'), owner);
        }

        // Then - the first are said by their id, the others by none, and each keeps the machine it was
        const read = await shown(journal);
        expect(sayings(read)).toStrictEqual([
            'machine dev could not delete lab, 3 times',
            ...ids.map(() => 'machine with no readable name could not delete lab'),
        ]);
        const made = new Set(read.map((line) => line.creation));
        expect(ids.filter((id) => !made.has(`${id}@20261130T000000Z`))).toStrictEqual([]);
        const rows = await shelf.list(context, askedLines.name);
        const text = rows.map((row) => new TextDecoder().decode(row.document)).join('');
        expect(text).not.toContain(secret);
    });

    test('a period leaves out the older lines of machines, and a damaged one is told', async () => {
        // Given - an act of dev three hours ago, one now, and a row nobody can read
        const { at, journal, shelf } = clocked();
        at(before(180));
        await journal.keep(about('web', start, dev), start, undefined, owner);
        at(noon);
        await journal.keep(about('lab', start, dev), start, undefined, owner);
        const spoilt = '2026-11-30T11:59:00.000000000Z/000009';
        await shelf.put(context, askedLines.name, spoilt, new TextEncoder().encode('{}'));
        const show = journal.calls.find((one) => one.meta().name === 'journal.show');

        // When - the last hour is read, and the whole
        const recent = await shown(journal, '{"since":"1h"}');
        const whole = await show?.invoke(context, '{}');

        // Then - the last hour holds the last act alone, and the damaged row is named
        expect(sayings(recent)).toStrictEqual(['machine dev started lab']);
        expect(JSON.stringify(whole)).toContain(spoilt);
    });
});
