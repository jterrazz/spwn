import { planning } from '../../../../../kernel/call/call.ts';
import { given, typed } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { personAsked } from '../../../../../kernel/confirmation/known.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { owned } from '../../../__tests__/machine/owned.ts';
import { over } from '../../../composition.ts';
import { create, remove } from '../../../contract/machines.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';

const context = background();
const spwns = 'mark/1/10/1/20';
const fails = async () => await Promise.reject(new Error('no answer'));
const forgot = 'Its machine is already gone. Spwn forgot it.';
const none = async () => await Promise.resolve(new Set<string>());

// value: the record of dev, shown as Build Box, a throwaway unless it is said, whose guest is in no list, the identity
// kept of it none when it is empty; beside it the guests handed.
function ground(
    there: readonly { identity: string; name: string }[],
    ephemeral = true,
    identity = spwns,
) {
    const technology = new Technology({ disk: 10, name: 'base' }, ...there);
    const shelf = inProcess();
    const made = '2026-11-30T09:00:00Z';
    const one = { ephemeral, id: 'dev', image: 'base', made, name: 'Build Box', system: 'linux' };
    const lay = (kept: { readonly guest?: string; readonly made?: string }) => {
        shelf.plant(store.name, 'dev', written({ ...one, ...kept }));
    };
    lay(identity === '' ? {} : { guest: identity });
    const host = owned(technology, shelf);
    const forgotten: string[] = [];
    host.forget = {
        forget: async (_context, creation) => {
            forgotten.push(creation);
            await Promise.resolve();
        },
    };
    const { calls } = over(host, []);
    const ask = async (name: string, input: object, on = typed(context, 'Build Box')) => {
        const handler = calls.find((call) => call.meta().name === name);
        return await handler?.invoke(on, JSON.stringify(input)).catch((error: unknown) => ({
            code: held(error)?.mode.code,
            subject: held(error)?.subject,
        }));
    };
    const kept = async () => {
        const [record] = await host.book.get(context, 'dev');
        const guests = await technology.guests();
        return [record !== undefined, guests.map((guest) => guest.name)];
    };
    return { ask, forgotten, host, kept, lay, technology };
}

// invariant: a record is forgotten only once its guest is known to be gone; no guest is ever touched for it.
describe('gone', () => {
    test('a delete of a throwaway whose guest is gone forgets it, says so, and its name is free', async () => {
        // Given - its record alone, beside a guest that is not Spwn's
        const { ask, forgotten, kept } = ground([{ identity: 'n/1/2/1/3', name: 'neighbor' }]);

        // When - it is planned, then deleted, then deleted again
        const plan = await ask(remove.name, { name: 'Build Box' }, planning(context));
        const before = await kept();
        const said = await ask(remove.name, { name: 'Build Box' });
        const again = await ask(remove.name, { name: 'Build Box' });

        // Then - the plan changed nothing and said it, and the delete forgot the record and nothing else
        expect([JSON.stringify(plan).includes('already gone'), before]).toStrictEqual([
            true,
            [true, ['base', 'neighbor']],
        ]);
        expect([said, again, await kept(), forgotten]).toStrictEqual([
            { id: 'dev', name: 'Build Box', note: forgot },
            { code: 'machine.no-machine', subject: 'Build Box' },
            [false, ['base', 'neighbor']],
            ['dev@20261130T090000Z'],
        ]);
        const made = await ask(
            create.name,
            { from: '', image: 'base', name: 'Build Box' },
            given(context),
        );
        expect(made).toMatchObject({ name: 'Build Box' });
    });

    test('one whose guest has another name now is kept, and that name is said', async () => {
        // Given - its guest renamed with Tart
        const { ask, kept } = ground([{ identity: spwns, name: 'theirs' }]);

        // When - it is deleted by its name
        const said = await ask(remove.name, { name: 'Build Box' });

        // Then - it is refused with the name its guest has, and nothing went
        expect([said, await kept()]).toStrictEqual([
            {
                code: 'machine.renamed-outside',
                subject: 'Build Box: its guest is theirs now',
            },
            [true, ['base', 'theirs']],
        ]);
    });

    test.each([
        ['gone', [], 'confirmation.name-needed'],
        ['named otherwise', [{ identity: spwns, name: 'theirs' }], 'machine.renamed-outside'],
    ])('a terminal about to ask a name hears of a guest %s', async (_what, there, code) => {
        // Given - its record alone, or with its guest renamed with Tart
        const { ask, kept } = ground(there);
        const before = await kept();

        // When - its delete is asked with no name, as a terminal asks it before its question
        const said = await ask(remove.name, { name: 'Build Box' }, personAsked(context));

        // Then - it waits for the name when that can forget it, and nothing changed
        expect(said).toMatchObject({ code });
        const after = await kept();
        expect(after).toStrictEqual(before);
    });

    test.each(['the list', 'the folders'])(
        'nothing is forgotten when %s cannot be read',
        async (what) => {
            // Given - Tart that fails that reading
            const { ask, kept, technology } = ground([]);
            const part = what === 'the list' ? 'guests' : 'bearer';
            const was: unknown = Reflect.get(technology, part);
            Object.assign(technology, { [part]: fails });

            // When - it is deleted by its name
            const said = await ask(remove.name, { name: 'Build Box' });
            Object.assign(technology, { [part]: was });

            // Then - the host failed, and the record stands
            const after = await kept();
            expect(said).toMatchObject({ code: 'machine.host-failed' });
            expect(after).toStrictEqual([true, ['base']]);
        },
    );

    test('a kept machine whose guest is gone is forgotten by a delete, and never by a night', async () => {
        // Given - the record of a kept machine whose guest is gone
        const { ask, host, kept } = ground([], false);

        // When - a night looks at it, then a person deletes it by its name
        const [seen] = await host.benches.inspect(context, none);
        const after = await kept();
        const said = await ask(remove.name, { name: 'Build Box' });

        // Then - the night left it with nothing to say, and the delete forgot it
        expect([seen?.gone, seen?.manual, seen?.eligible, after]).toStrictEqual([
            false,
            false,
            false,
            [true, ['base']],
        ]);
        expect([said, await kept()]).toStrictEqual([
            { id: 'dev', name: 'Build Box', note: forgot },
            [false, ['base']],
        ]);
    });

    test('an older record whose guest was renamed is left by a night, and its delete says only what is known', async () => {
        // Given - the record of a throwaway of which no identity was kept, and its guest renamed with Tart
        const { ask, host, kept } = ground([{ identity: spwns, name: 'theirs' }], true, '');

        // When - a night looks at it and is asked to remove it, then a person plans its delete and deletes it
        const [seen] = await host.benches.inspect(context, none);
        const one = { id: 'dev', made: '2026-11-30T09:00:00Z', completed: '' };
        const removed = await host.benches.remove(context, one, none).catch(() => 'refused');
        const after = await kept();
        const plan = await ask(remove.name, { name: 'Build Box' }, planning(context));
        const said = await ask(remove.name, { name: 'Build Box' });

        // Then - the night kept the record, and the delete forgot it without a word of a machine that is gone
        expect([seen?.gone, removed, after]).toStrictEqual([
            false,
            'refused',
            [true, ['base', 'theirs']],
        ]);
        expect(JSON.stringify(plan)).toContain('as no machine of that name is found any more');
        expect([said, await kept()]).toStrictEqual([
            {
                id: 'dev',
                name: 'Build Box',
                note: 'No machine of that name is found any more. Spwn forgot its own record.',
            },
            [false, ['base', 'theirs']],
        ]);
    });

    test.each([
        ['before the night removes it', { guest: spwns, made: '2026-12-02T09:00:00Z' }, false],
        ['while the night reads the folders', { guest: 'new/1/2/1/3' }, true],
    ])('a record made again %s is not forgotten', async (_what, again, reading) => {
        // Given - a throwaway a night saw gone, and its name taken again by another make
        const { host, kept, lay, technology } = ground([]);
        const [seen] = await host.benches.inspect(context, none);
        const bearer = async () => {
            lay(again);
            return await Promise.resolve('');
        };
        if (reading) {
            Object.assign(technology, { bearer });
        } else {
            lay(again);
        }

        // When - the night removes what it saw
        const one = { ...again, id: 'dev', made: '2026-11-30T09:00:00Z' };
        const removed = await host.benches.remove(context, one, none).catch(() => 'refused');

        // Then - it was gone when it was seen, and the record of the new make stands
        expect([seen?.gone, removed, await kept()]).toStrictEqual([
            true,
            'refused',
            [true, ['base']],
        ]);
    });
});
