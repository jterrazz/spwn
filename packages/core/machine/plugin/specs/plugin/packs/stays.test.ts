import { settled } from '@spwn/test/double';

import { recordedOf, withDocuments } from '../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, packOf, simulates } from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';

const line =
    'tool stays installed, though the file no longer names it: `spwn-next machinefile apply --on dev --remove` shows what taking it back does';

// value: dev with tool installed by Spwn, and a pack `base` that names it.
async function installed(): Promise<Bench> {
    const benched = bench();
    simulates(benched.dev, 'tool');
    benched.packs.set('base', packOf(['tool']));
    await benched.dev.command(...installing('tool'));
    return benched;
}

// value: the plan of one key of a file, which takes nothing back, beside what the record of the file keeps for tool.
async function planned(
    { dev, part }: Bench,
    file: Readonly<Record<string, string>>,
    of: { readonly key: string; readonly context?: Context; readonly record: readonly string[] },
): Promise<Prepared | undefined> {
    const key = (part.keys ?? []).find((one) => one.name === of.key);
    const record = new Map(of.record.map((name) => [name, '["tool"]']));
    const context = withDocuments(
        of.context ?? background(),
        new Map(Object.entries(file)),
        record,
    );
    return await key?.prepare?.(context, dev, file[of.key] ?? '', []);
}

function said(plan: Prepared | undefined): readonly string[] {
    return (plan?.notices ?? []).filter((one) => one.includes('no longer names'));
}

// invariant: a plugin whose line left the file stays until a person asks to take it back: the plan says so in one line
// with the words that do it, plans no step for it, and keeps it in the record those words read.
describe('stays', () => {
    afterEach(settled);

    test.each([
        ['plugins', { plugins: '[]' }],
        ['plugins', {}],
        ['packs', { packs: '[]' }],
        ['packs', {}],
    ])('what the key `%s` left is said once, for the file %j', async (key, file) => {
        // Given - tool installed, and a file that names it no longer
        const benched = await installed();

        // When - the key is planned
        const plan = await planned(benched, file, { key, record: [key] });

        // Then - one line, no step, and the record keeps tool
        expect([said(plan), plan?.steps, plan?.removes]).toStrictEqual([[line], [], []]);
        expect(plan && recordedOf(plan)).toBe('["tool"]');
    });

    test('a plugin the file still names through a pack is not said to stay', async () => {
        // Given - tool installed, its own line gone, and the pack base that names it
        const benched = await installed();

        // When - the key `plugins` is planned beside the pack
        const plan = await planned(
            benched,
            { packs: '["base"]', plugins: '[]' },
            { key: 'plugins', record: ['plugins'] },
        );

        // Then - nothing is said
        expect([said(plan), plan?.steps]).toStrictEqual([[], []]);
    });

    test('a plugin both records keep is said by `plugins` alone', async () => {
        // Given - tool installed, and a file that names it no longer
        const benched = await installed();
        const record = ['plugins', 'packs'];

        // When - both keys are planned
        const listed = await planned(benched, {}, { key: 'plugins', record });
        const packed = await planned(benched, {}, { key: 'packs', record });

        // Then - one line in all
        expect([said(listed), said(packed)]).toStrictEqual([[line], []]);
    });

    test('a night says nothing of it, and neither does a machine that holds it no longer', async () => {
        // Given - a machine with tool installed, and one without
        const benched = await installed();
        const of = { key: 'plugins', record: ['plugins'] };

        // When - a night plans the first, and a day the second
        const night = await planned(benched, {}, { ...of, context: withheld(background()) });
        const without = await planned(bench(), {}, of);

        // Then - neither says it, and the night's record still keeps it
        expect([said(night), said(without)]).toStrictEqual([[], []]);
        expect(night && recordedOf(night)).toBe('["tool"]');
    });
});
