import { marshal } from '../../../../kernel/call/json.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { every, noMachine } from '../../../host/host.ts';
import type { Open } from '../../../host/host.ts';
import { example } from '../__fixtures__/example.ts';
import { newMachine } from './__setup__/machine.adapter.ts';

const unreached: Open = async () => await Promise.reject(noMachine.of('dev'));

function pageOf(): NonNullable<ReturnType<typeof example>['pages']>[number] {
    const [one] = example().pages ?? [];
    if (one === undefined) {
        throw new Error('the specimen has no page');
    }
    return one;
}

describe('every', () => {
    test('a page read over every machine asks each machine, and one that cannot be reached is a row that says why', async () => {
        // Given - the specimen on a machine that answers, and a host that has no other
        const e = example();
        const machine = newMachine('dev', e).answer('hi there\n', 0, 'motd');
        const open: Open = async (_context, name) => {
            if (name !== machine.name()) {
                throw noMachine.of(name);
            }
            return await Promise.resolve(machine);
        };
        const read = every(e, pageOf(), open);

        // When - its page is read over both machines
        const document = await read?.(background(), [machine.name(), 'other'], 'all', '');

        // Then - the first row is its word of welcome, the second the reason it has none
        expect(document).toBeDefined();
        const written = marshal(document);
        expect(written).toContain('hi there');
        expect(written).toContain('this host has no machine of that name');
    });

    test('a page with no presenter over every machine has no read over them', () => {
        // Given - the specimen's page, and the same page with only a body for one machine
        const e = example();
        const { answers, blocks, icon, id, order, pattern, title } = pageOf();
        const body = blocks === undefined ? {} : { blocks };
        const single = { answers, ...body, icon, id, order, pattern, title };

        // When - each is asked for a read over every machine
        const over = every(e, pageOf(), unreached);
        const alone = every(e, single, unreached);

        // Then - only the page with a presenter over every machine has one
        expect(over).toBeDefined();
        expect(alone).toBeUndefined();
    });
});
