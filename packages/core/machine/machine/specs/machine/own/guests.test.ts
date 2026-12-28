import { planning } from '../../../../../kernel/call/call.ts';
import { undoneOf } from '../../../../../kernel/call/undone.ts';
import { given, named, typed } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { personAsked, shownAs } from '../../../../../kernel/confirmation/known.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { owned } from '../../../__tests__/machine/owned.ts';
import { over } from '../../../composition.ts';
import { cleanup, create, edit, list, remove, read as show } from '../../../contract/machines.ts';
import { store, unread, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();
const spwns = 'mark/1/10/1/20';

// value: the guest that is there now beside the identity its record kept, and what may take it.
const cases = {
    'another one': { guest: 'other/1/10/1/20', kept: spwns, takes: 'nothing' },
    'one no identity was kept of': { guest: spwns, kept: undefined, takes: 'a name typed' },
    'one that cannot be read': { guest: '', kept: spwns, takes: 'a name typed' },
    'one with the same mark in another place': {
        guest: 'mark/1/11/1/21',
        kept: spwns,
        takes: 'a name typed',
    },
    'the one Spwn made': { guest: spwns, kept: spwns, takes: 'its delete' },
} as const;

// value: a record whose make wrote it and never its guest.
const cut = { image: 'base', made: '2026-11-30T09:00:00Z', system: unread };

const rows = Object.entries(cases).map(([what, one]) => [what, one] as const);

// value: dev, shown as Build Box and stopped, over that guest, a throwaway when it is said, beside a neighbor.
function ground(guest: string, kept: string | undefined, ephemeral = false) {
    const technology = new Technology(
        { disk: 40, identity: guest, name: 'dev' },
        { identity: 'n', name: 'neighbor' },
        { disk: 10, name: 'base' },
    );
    const shelf = inProcess();
    const record = { ephemeral, id: 'dev', image: 'base', made: '2026-11-30T09:00:00Z' };
    shelf.plant(
        store.name,
        'dev',
        written({
            ...record,
            name: 'Build Box',
            system: 'linux',
            ...(kept === undefined ? {} : { guest: kept }),
        }),
    );
    const { calls } = over(owned(technology, shelf), []);
    const ask = async (call: { readonly name: string }, on: Context, input: object) => {
        const handler = calls.find((one) => one.meta().name === call.name);
        return await handler?.invoke(on, JSON.stringify(input));
    };
    const stands = async (): Promise<boolean> => {
        const guests = await technology.guests();
        return guests.some((one) => one.name === 'dev');
    };
    return { ask, shelf, stands, technology };
}

// value: the word of a person at a question: the name typed, with the mark they were shown.
function word(name: string, seen: string): Context {
    return typed(shownAs(context, seen), name);
}

// value: a refusal as a face reads it: its code, what it is about, its repair and the mark it asks by.
async function refusal(asked: Promise<unknown>) {
    const error = await asked.then(() => undefined).catch(held);
    const { mode, repair = '', seen = '', subject = '' } = error ?? {};
    return { code: mode?.code ?? '', repair, seen, subject };
}

// value: the mark of the doubt a machine shown holds, empty when it holds none.
function shownBy(answer: unknown): { readonly doubt: string } {
    const doubt =
        typeof answer === 'object' && answer !== null && 'doubt' in answer ? answer.doubt : '';
    return { doubt: typeof doubt === 'string' ? doubt : '' };
}

// invariant: no guest that is not proved to be the one Spwn made goes with nothing typed for that very guest.
describe('guests', () => {
    test.each(rows)('machines delete of %s', async (_what, { guest, kept, takes }) => {
        // Given - the record of dev over that guest
        const { ask, stands } = ground(guest, kept);

        // When - it is deleted by its name, as a script does, then with that name typed at the question it raised
        const first = await refusal(ask(remove, word('Build Box', ''), { name: 'dev' }));
        const after = await stands();
        const wrong = await refusal(ask(remove, word('neighbor', first.seen), { name: 'dev' }));
        const second = await refusal(ask(remove, word('Build Box', first.seen), { name: 'dev' }));

        // Then - only the proved one went at once, and only a doubtful one at the question
        const asks = takes === 'a name typed';
        const says = first.subject.includes('Build Box') && first.subject.includes('40 GB');
        expect([after, asks ? says : true, first.repair.includes('machines delete')]).toStrictEqual(
            [takes !== 'its delete', true, false],
        );
        expect([first.code, first.seen !== '', second.code, await stands()]).toStrictEqual(
            {
                'a name typed': ['machine.unproved', true, '', false],
                'its delete': ['', false, 'machine.no-machine', false],
                nothing: ['machine.not-ours', false, 'machine.not-ours', true],
            }[takes],
        );
        expect(wrong.code).toBe(
            takes === 'its delete' ? 'machine.no-machine' : 'confirmation.mismatch',
        );
    });

    test.each(rows)(
        'machines delete of %s before a person is asked its name',
        async (_what, one) => {
            // Given - the record of dev over that guest
            const { ask, stands } = ground(one.guest, one.kept);

            // When - it is asked with no name, by a script then by a terminal about to ask one, then by its name
            const script = await refusal(ask(remove, context, { name: 'dev' }));
            const person = await refusal(ask(remove, personAsked(context), { name: 'dev' }));
            const left = await stands();
            const byName = await refusal(ask(remove, word('Build Box', ''), { name: 'dev' }));

            // Then - the script hears what it always did, the person what the name alone would raise, and nothing went
            const waits = 'confirmation.name-needed';
            expect([script.code, script.seen, left]).toStrictEqual([waits, '', true]);
            expect(person).toStrictEqual(one.takes === 'its delete' ? script : byName);
        },
    );

    test.each([
        ['one that runs', 'dev', 'machine.running'],
        ['one that is not there', 'ghost', 'machine.no-machine'],
    ])('a person is asked no name for %s', async (_what, name, code) => {
        // Given - dev, which runs
        const { ask, technology } = ground(spwns, spwns);
        await technology.boot(context, 'dev', []);

        // When - a terminal about to ask a name asks its delete
        const person = await refusal(ask(remove, personAsked(context), { name }));

        // Then - it is refused by what no name changes
        expect(person.code).toBe(code);
    });

    test.each(rows)('machines cleanup of a throwaway over %s', async (_what, one) => {
        // Given - the record of a throwaway over that guest
        const { ask, stands } = ground(one.guest, one.kept, true);

        // When - the throwaways are cleaned up
        const done = await ask(cleanup, given(context), {});

        // Then - only the proved one goes, and any other is said to be left
        const goes = one.takes === 'its delete';
        expect([done, await stands()]).toMatchObject([
            goes ? { deleted: ['dev'] } : { deleted: [], left: [{ machine: 'dev' }] },
            !goes,
        ]);
    });

    test.each(rows)('the plans of machines delete and cleanup of %s', async (_what, one) => {
        // Given - the record of a throwaway over that guest
        const { ask, stands } = ground(one.guest, one.kept, true);

        // When - each is planned
        const deletes = await ask(remove, planning(context), { name: 'dev' }).catch(held);
        const cleans = await ask(cleanup, planning(context), {});

        // Then - each foretells what it would do of that guest, and nothing went
        const proved = one.takes === 'its delete';
        const [asks, takes] = ['Ask a person its name first', 'Delete Build Box (dev)'];
        const steps = { 'a name typed': [asks, takes], 'its delete': [takes], nothing: [] };
        const { mode } = held(deletes) ?? {};
        const leads = (plan: unknown): readonly string[] =>
            steps[one.takes].filter((lead) => JSON.stringify(plan).includes(lead));
        const foretold = JSON.stringify(cleans);
        expect([
            mode?.code,
            leads(deletes),
            foretold.includes(proved ? takes : 'Leave Build Box (dev), whose guest may not'),
            await stands(),
        ]).toStrictEqual([
            one.takes === 'nothing' ? 'machine.not-ours' : undefined,
            steps[one.takes],
            true,
            true,
        ]);
    });

    test.each(rows)('machines show of %s says what its delete then does', async (what, one) => {
        // Given - the record of dev over that guest, and how often its identity is read
        const { ask, technology } = ground(one.guest, one.kept);
        let reads = 0;
        const identity = technology.identity.bind(technology);
        technology.identity = async (...asked: Parameters<typeof identity>) => {
            reads += 1;
            return await identity(...asked);
        };

        // When - the fleet is listed, dev shown, then deleted by its name
        await ask(list, context, {});
        const listed = reads;
        const shown = await ask(show, context, { name: 'dev' });
        const first = await refusal(ask(remove, word('Build Box', ''), { name: 'dev' }));

        // Then - a list reads no identity, and the word shown is the one the delete goes by
        const proof = {
            'another one': 'other',
            'one no identity was kept of': 'unproved',
            'one that cannot be read': 'unread',
            'one with the same mark in another place': 'unproved',
            'the one Spwn made': 'proved',
        }[what];
        const codes = { other: 'machine.not-ours', proved: '' } as const;
        expect([listed, shown]).toMatchObject([0, { id: 'dev', proof }]);
        expect(shownBy(shown).doubt).toBe(first.seen);
        expect(first.code).toBe(
            proof === 'other' || proof === 'proved' ? codes[proof] : 'machine.unproved',
        );
    });

    test('the name typed for a doubt shown deletes that very guest, and never one put in its place', async () => {
        // Given - two machines no identity was kept of, each shown, the second's guest then swapped
        const [same, swapped] = [ground(spwns, undefined), ground(spwns, undefined)];
        const asks = [];
        for (const { ask } of [same, swapped]) {
            const { doubt } = shownBy(await ask(show, context, { name: 'dev' }));
            asks.push(
                async () => await refusal(ask(remove, word('Build Box', doubt), { name: 'dev' })),
            );
        }
        swapped.technology.identity = async () => await Promise.resolve('else/1/12/1/22');

        // When - the name is typed for each, with the mark it was shown by
        const ends = [];
        for (const asked of asks) {
            ends.push(await asked());
        }

        // Then - the first goes in one call, and the second is asked about again
        expect(ends.map((one) => one.code)).toStrictEqual(['', 'machine.unproved']);
        expect([await same.stands(), await swapped.stands()]).toStrictEqual([false, true]);
    });

    test('a machine renamed since it was shown is asked about again', async () => {
        // Given - a doubtful guest shown as Build Box, then renamed
        const { ask, stands } = ground(spwns, undefined);
        const { doubt } = shownBy(await ask(show, context, { name: 'dev' }));
        await ask(edit, context, { machine: 'dev', name: 'Lab' });

        // When - its new name is typed with the mark of the old one
        const refused = await refusal(ask(remove, word('Lab', doubt), { name: 'dev' }));

        // Then - it is asked about by another mark, and stands
        const there = await stands();
        expect([refused.code, refused.seen === doubt, there]).toStrictEqual([
            'machine.unproved',
            false,
            true,
        ]);
    });

    test('a machine whose guest was never made is shown with no word on whose it is', async () => {
        // Given - the record of a make cut before its guest
        const { ask, shelf } = ground(spwns, spwns);
        shelf.plant(store.name, 'cut', written({ ...cut, id: 'cut', name: 'cut' }));

        // When - it is shown
        const shown = await ask(show, context, { name: 'cut' });

        // Then - it is said not made, with neither a proof nor a mark of a doubt
        expect(shown).toMatchObject({ state: 'not-made' });
        expect(shown).not.toHaveProperty('proof');
        expect(shown).not.toHaveProperty('doubt');
    });

    test('a guest whose reading fails is shown unread, never proved', async () => {
        // Given - the guest Spwn made, whose files cannot be read
        const { ask, technology } = ground(spwns, spwns);
        technology.identity = async () => await Promise.reject(new Error('no such file'));

        // When - dev is shown
        const shown = await ask(show, context, { name: 'dev' });

        // Then - it is still shown, and says it was not read
        expect(shown).toMatchObject({ id: 'dev', proof: 'unread' });
    });

    test('a clean-up handed the mark of a doubt takes that guest only on its name', async () => {
        // Given - a doubtful throwaway, shown to a person
        const { ask, stands } = ground(spwns, undefined, true);
        const { seen } = await refusal(ask(remove, word('Build Box', ''), { name: 'dev' }));

        // When - the throwaways are cleaned up with that mark and any other word
        const done = await ask(cleanup, given(word('anything', seen)), {});

        // Then - it stays, and is said to be left
        expect([done, await stands()]).toMatchObject([
            { deleted: [], left: [{ machine: 'dev' }] },
            true,
        ]);
    });

    test.each([
        ['a doubtful throwaway', undefined, 'call.some-not-done: dev'],
        ['a proved throwaway', spwns, undefined],
    ])('a clean-up of %s ends by what it left', async (_what, kept, says) => {
        // Given - a throwaway whose guest is that one
        const { ask } = ground(spwns, kept, true);

        // When - the throwaways are cleaned up
        const done = await ask(cleanup, given(context), {});

        // Then - what is left is named as not done, and a clean-up that left nothing is done
        expect(undoneOf(cleanup.undone, done)?.message).toBe(says);
    });

    test('a disk whose size was not read has no size in the question', async () => {
        // Given - a doubtful guest whose disk Tart says nothing of
        const { ask, technology } = ground(spwns, undefined);
        const guests = technology.guests.bind(technology);
        technology.guests = async () => {
            const laid = await guests();
            return laid.map((one) => ({ ...one, disk: 0 }));
        };

        // When - it is deleted by its name
        const { subject } = await refusal(ask(remove, word('Build Box', ''), { name: 'dev' }));

        // Then - the loss is said with no figure
        expect(subject.endsWith('It would go for good with its disk')).toBe(true);
    });

    test('a guest swapped between the question and the name typed stays', async () => {
        // Given - a doubtful guest shown to a person, then deleted with Tart and made again by hand
        const { ask, stands, technology } = ground(spwns, undefined);
        const shown = await refusal(ask(remove, word('Build Box', ''), { name: 'dev' }));
        await technology.delete(context, 'dev');
        await technology.create(context, 'dev', 'neighbor');

        // When - the name is typed for the guest that was shown
        const second = await refusal(ask(remove, word('Build Box', shown.seen), { name: 'dev' }));

        // Then - it is asked again, about the guest there now
        expect([second.code, second.seen === shown.seen, await stands()]).toStrictEqual([
            'machine.unproved',
            false,
            true,
        ]);
    });

    test('a guest that is proved once its name is typed is asked about again', async () => {
        // Given - the guest Spwn made, shown to a person while its identity could not be read
        const { ask, stands, technology } = ground(spwns, spwns);
        const read = technology.identity.bind(technology);
        technology.identity = async () => await Promise.reject(new Error('unread'));
        const shown = await refusal(ask(remove, word('Build Box', ''), { name: 'dev' }));
        technology.identity = read;

        // When - its name is typed for the doubt
        const { code } = await refusal(ask(remove, word('Build Box', shown.seen), { name: 'dev' }));

        // Then - nothing went on an answer to another question
        expect([shown.code, code, await stands()]).toStrictEqual([
            'machine.unproved',
            'confirmation.changed',
            true,
        ]);
    });

    test('a machine made from now on keeps the identity of its guest, so its delete asks nothing more', async () => {
        // Given - a machine Spwn makes to be kept
        const { ask, technology } = ground(spwns, spwns);
        await ask(create, context, { image: 'base', name: 'Lab' });

        // When - it is deleted by its name alone
        const { code } = await refusal(ask(remove, named(context, 'Lab'), { name: 'lab' }));

        // Then - it went
        const guests = await technology.guests();
        expect([code, guests.map((one) => one.name)]).toStrictEqual([
            '',
            ['base', 'dev', 'neighbor'],
        ]);
    });
});
