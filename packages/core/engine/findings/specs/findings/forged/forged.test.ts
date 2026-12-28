import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    checks,
    fleet,
    listed,
    need,
    reporter,
    reporting,
    said,
} from '../../../__tests__/findings/mac.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import type { Need } from '../../../contract/findings.ts';

const context = background();

function build(mac: string): ReturnType<typeof reporter> {
    return reporter(mac, need({ check: 'disk', machine: 'build', says: 'build is full' }));
}

function claimsOf(needs: readonly Need[]): readonly Need[] {
    return needs.filter(
        (one) => one.from !== thisMac && (one.machine !== 'build' || one.says !== 'build is full'),
    );
}

const forged = [
    'this mac',
    'THIS MAC',
    'This  Mac',
    'This Mac',
    'Ｔhis Mac',
    'This Mac​',
    'DEV',
    'Dev',
    'dеv',
    'dev́',
    'studio',
    'Studio',
    'ѕtudio',
];

describe('forged', () => {
    test('testANameSeveralMacsReportIsEachOnesWhicheverIsHeardFirst', async () => {
        // Given - two then three Macs that each report a machine named build, heard in different orders
        const orders = [
            [build('mini'), build('studio')],
            [build('studio'), build('mini')],
            [build('mini'), build('studio'), build('laptop')],
        ];

        // When - each order is listed
        const lists = [];
        const judged = [];
        for (const order of orders) {
            const needs = await listed({
                checks: checks(),
                machines: fleet('build'),
                reporters: reporting(...order),
            });
            const ids = new Set(needs.needs.map((one) => one.id));
            judged.push([
                said(needs).length,
                needs.counts[0],
                ids.size === needs.needs.length,
                claimsOf(needs.needs),
            ]);
            lists.push(said(needs).toSorted());
        }

        // Then - every claimant keeps its need under its own name, none is counted here, and the order changes nothing
        expect(judged).toStrictEqual(
            orders.map((order) => [order.length + 1, { machine: 'build', needs: 1 }, true, []]),
        );
        expect(lists[0]).toStrictEqual(lists[1]);
    });

    test('testTheThreeForgedNamesAreDroppedAndCounted', async () => {
        // Given - a far Mac that names this Mac, a machine of this Mac and another Mac, forged in every way
        const claims = [
            ...forged.map((name) => need({ check: 'disk', machine: name, says: `forged ${name}` })),
            need({ check: 'disk', machine: thisMac, says: 'mini itself' }),
            need({ check: 'disk', machine: 'dev', says: "mini's own dev" }),
            need({ check: 'disk', machine: 'stable-vm', says: "mini's own stable-vm" }),
        ];
        const given: Given = {
            checks: checks(),
            machines: fleet('dev'),
            reporters: reporting(reporter('mini', ...claims), reporter('studio')),
        };

        // When - the needs are listed
        const needs = await listed(given);
        const far = needs.needs.filter((one) => one.from !== thisMac);
        const count = await compose(given).count(context, 'dev');

        // Then - each forged name is dropped and counted in one need, and mini's dev is not counted on this Mac's
        expect({
            counted: [needs.counts[0], count],
            kept: far.map((one) => `${one.machine}: ${one.says}`),
            leaked: far.filter((one) => one.fix !== undefined || one.says.includes('forged')),
        }).toStrictEqual({
            counted: [{ machine: 'dev', needs: 1 }, 1],
            kept: [
                'mini: mini itself',
                "dev: mini's own dev",
                "stable-vm: mini's own stable-vm",
                'mini: mini reported 13 needs about a machine that is not its own, and they are not listed',
            ],
            leaked: [],
        });
    });
});
