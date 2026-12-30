import { example } from '@spwn/extensions/example';

import { background } from '../../../../kernel/confirmation/context.ts';
import { newMachine } from '../../../__tests__/extensiontest/machine.adapter.ts';
import { every, noMachine } from '../../../host/host.ts';
import type { Open } from '../../../host/host.ts';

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

        // Then - each row opens its own machine, even the one that could not be read
        expect(document).toMatchObject({
            blocks: [
                {
                    kind: 'table',
                    columns: ['Machine', 'Word'],
                    rows: [
                        [
                            { kind: 'named', label: 'dev', opens: 'machine/dev' },
                            { kind: 'text', quiet: false, text: 'hi there' },
                        ],
                        [
                            { kind: 'named', label: 'other', opens: 'machine/other' },
                            {
                                kind: 'text',
                                quiet: true,
                                text: 'this host has no machine of that name',
                            },
                        ],
                    ],
                },
            ],
        });
    });

    test('a page read over every machine hands its presenter the scope and the span picked, a scope of no machine too', async () => {
        // Given - the specimen's page, its presenter over every machine noting what it is handed
        const e = example();
        const handed: string[] = [];
        const page = pageOf();
        const noting = {
            ...page,
            every: (scoped: string) => {
                handed.push(scoped);
                const drawn = page.every?.(scoped);
                if (drawn === undefined) {
                    throw new Error('the specimen draws no page over every machine');
                }
                return drawn;
            },
        };
        const read = every(e, noting, unreached);

        // When - it is read over no machine under 1 h, and over no machine with no span picked
        await read?.(background(), [], 'all', '1h');
        await read?.(background(), [], 'dev', '');

        // Then - the presenter is handed the scope, the span and no row
        expect(handed).toStrictEqual([
            '{"scope":"all","span":"1h","rows":[]}',
            '{"scope":"dev","span":"","rows":[]}',
        ]);
    });

    test('a page with no presenter over every machine has no read over them', () => {
        // Given - the specimen's page, and the same page with only a body for one machine
        const e = example();
        const { answers, blocks, icon, id, order, pattern, title } = pageOf();
        const body = blocks === undefined ? {} : { blocks };
        const single = { answers, ...body, icon, id, order, pattern, title };

        // When - request a fleet view from the single-machine page
        const alone = every(e, single, unreached);

        // Then - the host does not invent a fleet reader for it
        expect(alone).toBeUndefined();
    });
});
