import { settled } from '@spwn/test/double';

import { updatesOf, withDocuments } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import {
    digestOf,
    installing,
    planning,
    removal,
    seeing,
} from '../../../__tests__/plugin/asked.ts';
import { following, inWorld } from '../../../__tests__/plugin/store.ts';
import { changed } from '../../../contract/documents.ts';

const filter = '@fleet/jq';
const editor = '@fleet/zed';
const names = [filter, editor];
const day = given(background());
const night = withheld(background());

const asks =
    'Spwn installed these before it kept receipts: jq 1.0 (brew), zed 2.0 (cask). Confirm that they are still its copies, and it will update them again, and never remove them';
const waits =
    'Spwn installed jq (brew), zed (cask) before it kept receipts, so an update leaves what it cannot tell from another copy. Apply the file by day, or install again with the digest of the plan, to confirm that these copies are still its own: it then updates them again';

// value: the root's word: never asked.
async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('no root is asked'));
}

function manifest(install: string): string {
    return `kind: plugin\nsummary: 'An app.'\napp:\n    install:\n        ${install}\n`;
}

// value: a record as a Spwn that kept no receipt wrote it, its formula at 0.9.
function unreceipted(row: string): string {
    const plain = JSON.stringify(JSON.parse(row), (key, value: unknown) =>
        key === 'before' || key === 'receipts' ? undefined : value,
    );
    return plain.replace('"version":"1.0"', '"version":"0.9"');
}

// value: a Mac that follows a file of a formula and a cask, both installed by a Spwn that kept no receipt and one of
// them behind, and what its file plans and carries.
async function old() {
    const wanted = JSON.stringify(names);
    const beside = new Map([
        [filter, manifest('brew: jq')],
        [editor, manifest('cask: zed')],
    ]);
    const followed = following({ plugins: wanted });
    const dev = inWorld('bare macos', { beside, store: false }, new Map(), followed);
    dev.held.add('brew');
    await dev.command(...installing(...names));
    for (const [at, row] of await dev.shelf.rows(background())) {
        dev.shelf.lay(at, unreceipted(row));
    }
    dev.ran.splice(0);
    const key = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
    const filed = (context: Context) =>
        withDocuments(context, new Map([['plugins', wanted]]), new Map());
    return {
        dev,
        plan: async (context: Context) => await key?.prepare?.(filed(context), dev, wanted, []),
        rows: async () => {
            const rows = await dev.shelf.rows(background());
            return [...rows.values()].join('\n');
        },
        update: async (context: Context) =>
            key === undefined ? undefined : await updatesOf(key)?.(context, dev),
        wrote: () =>
            dev.ran.filter((line) => /brew (?:install|upgrade|uninstall) --[cf]/u.test(line)),
    };
}

afterEach(settled);

describe('old', () => {
    // invariant: a person's yes to the one step that names each copy gives Spwn its updates back, and nothing else.
    test('an apply by day asks once about every copy from before receipts, and its yes brings updates back', async () => {
        // Given - the plan of the day
        const { dev, plan, rows, update, wrote } = await old();
        const held = [...dev.held];
        const planned = await plan(background());

        // When - the person says yes
        const carried = await planned?.carry?.(day, noRoot);

        // Then - one step was shown, both copies have a receipt, and the machine was not touched
        expect(planned?.steps.map((step) => step.does())).toStrictEqual([asks]);
        expect(carried).toStrictEqual([[{ does: asks, output: '' }], undefined, []]);
        const kept = await rows();
        expect([kept.match(/"confirmed":true/gu)?.length, [...dev.held], wrote()]).toStrictEqual([
            2,
            held,
            [],
        ]);

        // Then - the next plan asks nothing, and the night updates again
        const next = await plan(background());
        const nightly = await update(night);
        expect([
            next?.steps,
            nightly?.notices,
            nightly?.steps.map((step) => step.does()),
        ]).toStrictEqual([[], undefined, [`update the formula jq (1.0) for ${filter}`]]);
    });

    // invariant: what a removal would take is asked of the manager by a removal, never by each plan of an old record.
    test('a plan of old records says they stay, and simulates no removal', async () => {
        // Given - the two records
        const { dev, plan } = await old();

        // When - an apply is planned
        const planned = await plan(background());

        // Then - each is said to stay, and Homebrew was not asked what else would go
        expect(planned?.notices).toStrictEqual([
            `${filter}: leave jq on removal, no receipt, so Spwn does not know who installed it. Removing the plugin gives the command to remove it yourself`,
            `${editor}: leave zed on removal, no receipt, so Spwn does not know who installed it. Removing the plugin gives the command to remove it yourself`,
        ]);
        expect(dev.ran.filter((line) => line.includes('brew uses'))).toStrictEqual([]);
    });

    // invariant: that yes never lets Spwn remove a copy, before an update of it or after: a person may have made it.
    test.each([false, true])(
        'a copy confirmed is never removed, updated since: %p',
        async (moved) => {
            // Given - copies confirmed, and updated by a night when said
            const { dev, plan, update, wrote } = await old();
            const planned = await plan(background());
            await planned?.carry?.(day, noRoot);
            if (moved) {
                const nightly = await update(night);
                await nightly?.carry?.(night, noRoot);
            }
            const before = wrote().length;

            // When - its plugin is removed
            const [exit, output] = await dev.command(...removal(filter));

            // Then - it stays, with the command to remove it
            expect([exit, before, wrote().length]).toStrictEqual([0, moved ? 1 : 0, before]);
            expect(strict(output, changed).notices).toStrictEqual([
                `${filter}: left jq, it was confirmed for updates only. To remove it yourself, run \`brew uninstall --formula jq\``,
            ]);
        },
    );

    test('a night asks nothing, takes nothing, and says it once', async () => {
        // Given - the same machine
        const { plan, rows, update, wrote } = await old();
        const before = await rows();

        // When - the night plans the file, then its update, and carries both
        const applied = await plan(night);
        const updated = await update(night);
        await applied?.carry?.(night, noRoot);
        await updated?.carry?.(night, noRoot);

        // Then - no step, one sentence, and the records as they were
        expect([applied?.steps, updated?.steps]).toStrictEqual([[], []]);
        expect(updated?.notices).toStrictEqual([waits]);
        expect([await rows(), wrote()]).toStrictEqual([before, []]);
    });

    test('a plan carried with no word takes nothing, and says so', async () => {
        // Given - the plan of the day
        const { plan, rows } = await old();
        const before = await rows();
        const planned = await plan(background());

        // When - it is carried with no yes
        const carried = await planned?.carry?.(background(), noRoot);

        // Then - nothing ran and nothing was written
        const after = await rows();
        expect(carried).toStrictEqual([[], undefined, [waits]]);
        expect(after).toBe(before);
    });

    test('a copy put in after the plan is not the one confirmed', async () => {
        // Given - the plan of the day, then the formula installed again by hand
        const { dev, plan, rows } = await old();
        const planned = await plan(background());
        dev.held.delete('formula:jq');
        dev.held.add('formula:jq');

        // When - the person says yes to what the plan named
        const carried = await planned?.carry?.(day, noRoot);

        // Then - the cask alone has a receipt, and the next plan is another plan
        expect(carried?.[2]?.join('\n')).toContain('left jq, the installed copy changed');
        const kept = await rows();
        expect(kept.match(/"confirmed":true/gu)).toHaveLength(1);
        const next = await plan(background());
        expect(next?.steps.map((step) => step.does())).not.toStrictEqual([asks]);
    });

    test('an install by hand takes a receipt only with the digest of the plan that shows it', async () => {
        // Given - the plan by hand of both plugins
        const { dev, rows } = await old();
        const before = await rows();
        const planned = await dev.command(...planning(...names));

        // When - they are installed again with no digest, then with it
        const [blind] = await dev.command(...installing(...names));
        const after = await rows();
        const [seen, output] = await dev.command(...seeing(digestOf(planned), ...names));

        // Then - the first took nothing, the second both
        expect([blind, after]).toStrictEqual([0, before]);
        expect([seen, strict(output, changed).steps.map((step) => step.does)]).toStrictEqual([
            0,
            [asks],
        ]);
        const kept = await rows();
        expect(kept.match(/"confirmed":true/gu)).toHaveLength(2);
    });

    // invariant: the digest a person saw names the copies too: another one, at the very same version, is another plan.
    test('a copy put in after the plan shown refuses its digest, and takes no receipt', async () => {
        // Given - the plan of both, then the formula installed again at its version
        const { dev, rows } = await old();
        const planned = await dev.command(...planning(...names));
        dev.held.delete('formula:jq');
        dev.held.add('formula:jq');

        // When - it is installed with the digest of that plan
        const [exit, , refused] = await dev.command(...seeing(digestOf(planned), ...names));

        // Then - the plan changed, and nothing is Spwn's
        expect(exit).not.toBe(0);
        expect(refused).toContain('plugins.plan-changed');
        const stored = await rows();
        expect(stored).not.toContain('"receipts"');
    });

    // invariant: a copy confirmed for updates stays so on the record it passes to.
    test('a confirmed copy another plugin needs passes on as confirmed, and is never removed', async () => {
        // Given - a confirmed formula two plugins name, whose first plugin leaves
        const { dev, plan, rows, wrote } = await old();
        const planned = await plan(background());
        await planned?.carry?.(day, noRoot);
        const stored = await dev.shelf.rows(background());
        const row = [...stored.values()].find((each) => each.includes('"names":["jq"]'));
        const other = new Map<string, unknown>([
            ['plugin', '@fleet/heir'],
            ['added', []],
            ['receipts', undefined],
        ]);
        const heir = JSON.stringify(
            JSON.parse(row ?? '{}', (key, value: unknown) =>
                other.has(key) ? other.get(key) : value,
            ),
        );
        dev.shelf.lay('@fleet/heir on dev', heir);
        const [first] = await dev.command(...removal(filter));
        const passed = await rows();

        // When - the heir leaves too
        const [second] = await dev.command(...removal('@fleet/heir'));

        // Then - its record held the word, and Homebrew removed nothing
        expect([first, second, wrote()]).toStrictEqual([0, 0, []]);
        expect(passed).toMatch(
            /"confirmed":true[^\n]*"plugin":"@fleet\/heir"|"plugin":"@fleet\/heir"[^\n]*"confirmed":true/u,
        );
    });
});
