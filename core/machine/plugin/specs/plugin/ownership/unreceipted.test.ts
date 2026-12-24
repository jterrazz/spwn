import { settled } from '@spwn/test/double';

import { updatesOf, withDocuments } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { changed } from '../../../contract/documents.ts';
import { installing, removal } from '../__setup__/asked.ts';
import { following, inWorld } from '../__setup__/store.ts';

const filter = '@fleet/jq';
const editor = '@fleet/zed';
const names = [filter, editor];
const day = given(background());
const night = withheld(background());

const waits = [
    `${filter}: left jq, no receipt, so Spwn does not know who installed it. To give it to Spwn, run \`brew uninstall --formula jq\`, then apply`,
    `${editor}: left zed, no receipt, so Spwn does not know who installed it. To give it to Spwn, run \`brew uninstall --cask zed\`, then apply`,
];

// value: the root's word: never asked.
async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('no root is asked'));
}

function manifest(install: string): string {
    return `kind: plugin\nsummary: 'An app.'\napp:\n    install:\n        ${install}\n`;
}

// value: a record that holds no receipt, its formula at 0.9.
function unreceipted(row: string): string {
    const plain = JSON.stringify(JSON.parse(row), (key, value: unknown) =>
        key === 'before' || key === 'receipts' ? undefined : value,
    );
    return plain.replace('"version":"1.0"', '"version":"0.9"');
}

// value: a Mac that follows a file of a formula and a cask, both recorded with no receipt and one of them behind,
// and what its file plans and carries.
async function bare() {
    const wanted = JSON.stringify(names);
    const beside = new Map([
        [filter, manifest('brew: jq')],
        [editor, manifest('cask: zed')],
    ]);
    const followed = following({ plugins: wanted });
    const dev = inWorld('bare macos', { beside, store: false }, new Map(), followed);
    dev.held.add('brew');
    await dev.command(...installing(...names));
    const installed = await dev.shelf.rows(background());
    for (const [at, row] of installed) {
        dev.shelf.lay(at, unreceipted(row));
    }
    dev.ran.splice(0);
    const key = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
    const filed = (context: Context) =>
        withDocuments(context, new Map([['plugins', wanted]]), new Map());
    return {
        dev,
        // value: the receipts of the install again, each with the mark, and the formula still behind.
        mark: async () => {
            for (const [at, row] of installed) {
                const marked = row.replaceAll('"copy":', '"confirmed":true,"copy":');
                dev.shelf.lay(at, marked.replace('"version":"1.0"', '"version":"0.9"'));
            }
            await Promise.resolve();
        },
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

describe('unreceipted', () => {
    // invariant: a record says what was asked, and only a receipt says which copy is Spwn's.
    test('an apply plans nothing for it, by day or by night, and its record stays as it is', async () => {
        // Given - the two records
        const { plan, rows, wrote } = await bare();
        const before = await rows();

        // When - the file is planned by day and by night, and carried
        const daily = await plan(background());
        const nightly = await plan(night);
        await daily?.carry?.(day, noRoot);
        await nightly?.carry?.(night, noRoot);

        // Then - no step, no manager asked to write, and the records as they were
        const after = await rows();
        expect([daily?.steps, nightly?.steps, after, wrote()]).toStrictEqual([[], [], before, []]);
    });

    test('an update leaves it, and says why and how to give it to Spwn', async () => {
        // Given - the same machine
        const { rows, update, wrote } = await bare();
        const before = await rows();

        // When - the night updates the file
        const updated = await update(night);
        await updated?.carry?.(night, noRoot);

        // Then - one sentence each, and nothing moved
        const after = await rows();
        expect([updated?.steps, updated?.notices]).toStrictEqual([[], waits]);
        expect([after, wrote()]).toStrictEqual([before, []]);
    });

    test('a removal leaves the copy, with the command to remove it', async () => {
        // Given - the same machine
        const { dev, wrote } = await bare();

        // When - its plugin is removed
        const [exit, output] = await dev.command(...removal(filter));

        // Then - it stays, and nothing ran
        expect([exit, wrote()]).toStrictEqual([0, []]);
        expect(strict(output, changed).notices).toStrictEqual([
            `${filter}: left jq, no receipt, so Spwn does not know who installed it. To remove it yourself, run \`brew uninstall --formula jq\``,
        ]);
    });

    // invariant: a copy a person said Spwn may update is never removed, updated since or not: a person may have made it.
    test.each([false, true])(
        'a copy marked for updates only is never removed, updated since: %p',
        async (moved) => {
            // Given - a receipt that holds the mark, and an update by a night when said
            const { dev, mark, update, wrote } = await bare();
            await mark();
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
});
