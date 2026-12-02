import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { carried, clearedStore, compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import {
    checks,
    code,
    firstNeed,
    fleet,
    handlerOf,
    id,
    invoke,
    listed,
    need,
    needsOf,
    reporter,
    reporting,
    unreadable,
} from '../__setup__/mac.ts';

const context = background();
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const far =
    '{"kind":"clearance","says":"the disk is full","from":"mini","machine":"dev","check":"disk"}';

const diskFull = [
    {
        name: 'disk',
        read: async () =>
            await Promise.resolve([{ repair: 'free some space', says: 'the disk is full' }]),
    },
];

function on(machine: string, shelf: ReturnType<typeof inProcess>): Given {
    return { checks: diskFull, machines: fleet(machine), shelf: () => shelf };
}

async function refusedBy(call: () => Promise<unknown>): Promise<unknown> {
    return await call().then(
        () => undefined,
        (error: unknown) => error,
    );
}

describe('clear', () => {
    test('testANeedClearedAtThisMacLeavesTheListUntilAll', async () => {
        // Given - one brick composed with two machines and a far Mac
        const mini = reporter('Mac mini', need({ says: 'full' }));
        const composed = compose({
            checks: checks(),
            machines: fleet('dev', 'lab'),
            reporters: reporting(mini),
        });
        const clearing = handlerOf(composed.calls, 'needs.clear');
        const before = await needsOf(composed.calls, '{}');
        const full = before.needs[0] ?? need({});
        const countBefore = await composed.count(context, 'dev');

        // When - its first need is cleared, then listed, with --all, and an id nothing holds is cleared
        const cleared = await clearing.invoke(context, id(full));
        const after = await needsOf(composed.calls, '{}');
        const all = await needsOf(composed.calls, '{"all":"true"}');
        const none = await refusedBy(
            async () => await clearing.invoke(context, '{"id":"00000000"}'),
        );
        const countAfter = await composed.count(context, 'dev');
        const ofDev = await composed.of(context, 'dev');
        const meta = clearing.meta();

        // Then - it leaves the list and every count, is listed marked with --all, and a clear is this Mac's alone
        expect({
            all: [all.needs.length, all.needs.some((one) => one.id === full.id && one.cleared)],
            before: [full.machine, full.says, countBefore],
            cleared: marshal(cleared),
            counts: [after.counts[0], countAfter, ofDev.length],
            kept: after.needs.some((one) => one.id === full.id),
            meta: [meta.far, meta.plans],
            none: code(none),
        }).toStrictEqual({
            all: [before.needs.length, true],
            before: ['dev', 'dev is full', 1],
            cleared: `{"need":"${full.id}"}`,
            counts: [{ machine: 'dev', needs: 0 }, 0, 0],
            kept: false,
            meta: [false, true],
            none: 'findings.no-need',
        });
    });

    test('testAClearOutlivesTheEngine', async () => {
        // Given - a memory, and a need cleared in it
        const shelf = inProcess();
        const given: Given = { checks: checks(), machines: fleet('dev'), shelf: () => shelf };
        const full = await firstNeed(given);
        const [, cleared] = await invoke(given, 'needs.clear', id(full));

        // When - the brick is composed again on that memory, then on one that cannot be read
        const again = await listed(given);
        const count = await compose(given).count(context, 'dev');
        const broken = await listed({ ...given, shelf: () => unreadable(shelf) });

        // Then - the need stays cleared, and a memory that cannot be read hides no need
        expect(cleared).toBeUndefined();
        expect([again.needs.some((one) => one.id === full.id), count]).toStrictEqual([false, 0]);
        expect(broken.needs.some((one) => one.id === full.id && !one.cleared)).toBe(true);
    });

    test('testAClearFollowsItsMachineRenamed', async () => {
        // Given - a need of dev cleared, and a clear of another Mac's dev
        const shelf = inProcess();
        const first = await firstNeed(on('dev', shelf));
        await invoke(on('dev', shelf), 'needs.clear', id(first));
        shelf.plant(clearedStore.name, '0000beef', encoder.encode(far));

        // When - dev is renamed box
        await shelf.rekey(context, [carried('dev', 'box')]);

        // Then - the other Mac's clear is left, box's need is cleared, and a new dev finds its need cleared nowhere
        const [kept, found] = await shelf.get(context, clearedStore.name, '0000beef');
        const box = await listed(on('box', shelf));
        const fresh = await listed(on('dev', shelf));
        expect({
            box: box.needs,
            fresh: fresh.needs.map((one) => [one.id, one.cleared]),
            left: [found, decoder.decode(kept)],
        }).toStrictEqual({ box: [], fresh: [[first.id, false]], left: [true, far] });
    });
});
