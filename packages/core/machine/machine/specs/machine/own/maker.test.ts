import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { owned } from '../../../__tests__/machine/owned.ts';
import { over } from '../../../composition.ts';
import { list, read as show } from '../../../contract/machines.ts';
import { store, unread, written } from '../../../internal/infrastructure/own/record.ts';
import type { Record } from '../../../internal/infrastructure/own/record.ts';

const context = background();
const made = '2026-11-30T09:00:00Z';
const creation = 'dev@20261130T090000Z';

// value: a fleet of those records, each over a guest of its own but the one whose system is not read yet, and the
// maker `list` then `show` say of each.
function fleet(records: readonly Record[]) {
    const guests = records.filter((one) => one.system !== unread);
    const technology = new Technology(...guests.map((one) => ({ name: one.id })));
    const shelf = inProcess();
    for (const one of records) {
        shelf.plant(store.name, one.id, written(one));
    }
    const { calls } = over(owned(technology, shelf), []);
    const ask = async (call: { readonly name: string }, input: object): Promise<unknown> =>
        await calls
            .find((one) => one.meta().name === call.name)
            ?.invoke(context, JSON.stringify(input));
    return {
        listed: async () => await ask(list, {}),
        shown: async (name: string) => await ask(show, { name }),
    };
}

function record(id: string, more: Partial<Record> = {}): Record {
    return { id, image: 'base', made, name: id, system: 'linux', ...more };
}

const child = record('lab', { by: creation, by_name: 'dev' });

// invariant: who made a machine is said by its list and its show alike, by the creation its record kept: never by a
// name, which a machine made since may have.
describe('maker', () => {
    test.each([
        ['there', record('dev'), { creation, id: 'dev', name: 'dev' }],
        ['renamed since', record('dev', { name: 'Desk' }), { creation, id: 'dev', name: 'dev' }],
        [
            'deleted, its name given to another',
            record('dev', { made: '2026-12-01T09:00:00Z' }),
            { creation, gone: true, id: 'dev', name: 'dev' },
        ],
    ])('a machine whose maker is %s', async (_what, dev, maker) => {
        // Given - dev, and lab which a machine named dev made
        const { listed, shown } = fleet([dev, child]);

        // When - the fleet is listed, and each is shown
        const [all, lab, own] = [await listed(), await shown('lab'), await shown('dev')];

        // Then - lab says its maker, and the one its owner made says none
        expect(all).toMatchObject({ machines: [{ id: 'dev' }, { id: 'lab', maker }] });
        expect(JSON.stringify(all).split('"maker"')).toHaveLength(2);
        expect(lab).toMatchObject({ maker });
        expect(own).not.toHaveProperty('maker');
    });

    test('a machine still being made says its maker', async () => {
        // Given - lab, whose make has written its record and no guest
        const { listed } = fleet([record('dev'), { ...child, system: unread }]);

        // When - the fleet is listed
        const all = await listed();

        // Then - it is there, not made yet, under its maker
        const maker = { creation, id: 'dev', name: 'dev' };
        expect(all).toMatchObject({ machines: [{}, { id: 'lab', maker, state: 'not-made' }] });
    });
});
