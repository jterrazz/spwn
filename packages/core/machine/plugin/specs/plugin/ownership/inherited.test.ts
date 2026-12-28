import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf, removal } from '../../../__tests__/plugin/bench.ts';
import { walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';
import { carries } from '../../../contract/documents.ts';

const context = background();
const tool = '@fleet/tool';
const other = '@fleet/other';
const managers = ['apt', 'cask', 'formula'] as const;

// value: two plugins that name the same packages, the first of which brought them.
async function two(by: (typeof managers)[number]) {
    const one = walk(by);
    one.beside.set(other, one.file);
    const first = await one.dev.command(...installing(tool));
    const second = await one.dev.command(...installing(other));
    if (first[0] !== 0 || second[0] !== 0) {
        throw new Error('the two installs failed');
    }
    one.trace.length = 0;
    const name = by === 'apt' ? 'tool' : by === 'cask' ? 'zed' : 'jq';
    return { ...one, name };
}

async function listed(one: Awaited<ReturnType<typeof two>>): Promise<readonly string[]> {
    const [, output] = await one.dev.command('plugins', 'list', '--on', 'dev');
    return strict(output, carries).plugins.map((row) => row.plugin);
}

afterEach(settled);

describe('inherited', () => {
    test.each(managers)(
        'a plugin removed while another needs its package leaves the list, and the other takes the package back (%s)',
        async (by) => {
            // Given - the second plugin needs what the first brought
            const one = await two(by);

            // When - the first is removed, then the second
            const [first] = await one.dev.command(...removal(tool));
            const [between, there] = [await listed(one), one.present(one.name)];
            const [last] = await one.dev.command(...removal(other));

            // Then - the first left at once, and the package went with the last that needed it
            expect([first, between, there]).toStrictEqual([0, [other], true]);
            expect([last, await listed(one), one.present(one.name)]).toStrictEqual([0, [], false]);
        },
    );

    test.each(managers.flatMap((by) => [[by, 'put'] as const, [by, 'delete'] as const]))(
        'a removal by %s whose %s fails keeps the receipt, and the same removal then finishes',
        async (by, failing) => {
            // Given - the trace of a removal, and the same one with that write failing
            const healthy = await two(by);
            await healthy.dev.command(...removal(tool));
            const at = healthy.trace.indexOf(failing);
            const one = await two(by);
            one.inject(at + 1, 'fail');

            // When - it is removed, removed again, then the other is
            const [cut] = await one.dev.command(...removal(tool));
            one.inject(-1, 'fail');
            const kept = one.present(one.name);
            await one.dev.command(...removal(tool));
            const [last] = await one.dev.command(...removal(other));

            // Then - the package stayed for the one that needed it, and went at the end
            expect([at === -1, cut === 0, kept]).toStrictEqual([false, false, true]);
            expect([last, one.present(one.name), await listed(one)]).toStrictEqual([0, false, []]);
        },
    );

    test('a move away from a package another plugin needs passes its receipt on too', async () => {
        // Given - two plugins that name one formula, the first of which brought it and now offers a cask
        const one = await two('formula');
        one.beside.set(tool, `${one.file.trimEnd()}\n        cask: zed\n`);

        // When - the first moves to the cask, then the other is removed
        const move = ['plugins', 'move', '--on', 'dev', tool, '--to', 'cask'];
        const [moved] = await one.dev.command(...move);
        const [stood, heir] = [
            one.present(one.name),
            await recordOf(one.dev.shelf, context, other),
        ];
        const [last] = await one.dev.command(...removal(other));

        // Then - the formula stayed for the other, and went with it
        expect([moved, stood, heir?.added]).toStrictEqual([0, true, ['jq']]);
        expect([last, one.present(one.name)]).toStrictEqual([0, false]);
    });

    test('a copy the owner put in its place is nobody’s receipt, whoever holds the row', async () => {
        // Given - the receipt passed on, then the owner's own copy
        const one = await two('formula');
        await one.dev.command(...removal(tool));
        const heir = await recordOf(one.dev.shelf, context, other);
        one.replace(one.name);

        // Then - removing the heir leaves it
        const [exit] = await one.dev.command(...removal(other));
        expect(heir?.receipts?.map((receipt) => receipt.name)).toStrictEqual([one.name]);
        expect([exit, one.present(one.name)]).toStrictEqual([0, true]);
    });
});
