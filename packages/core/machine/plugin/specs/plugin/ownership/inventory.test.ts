import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf, removal, updating } from '../../../__tests__/plugin/bench.ts';
import { requirements, walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';

const tool = '@fleet/tool';
const context = background();

afterEach(settled);

describe('inventory', () => {
    test('an update cannot mistake an older shortened row for the full method', async () => {
        // Given - only the first package reached an older install record
        const one = walk('apt');
        const { dev } = one;
        await one.seed('remove');
        const row = await recordOf(dev.shelf, context, tool);
        dev.shelf.lay(
            `${tool} on dev`,
            JSON.stringify({
                ...row,
                kind: 'install',
                names: ['tool'],
                added: ['tool'],
                receipts: undefined,
            }),
        );
        dev.held.delete('apt:tool-data');

        // Then - update refuses to say the whole plugin was updated, install repairs the missing package
        const [upgraded] = await dev.command(...updating(tool));
        expect(upgraded).not.toBe(0);
        const [started] = await dev.command(...installing(tool));
        expect(started).toBe(0);
        expect(one.present('tool-data')).toBe(true);
        await dev.command(...removal(tool));
        expect(one.present('git')).toBe(true);
        expect(one.present('tool')).toBe(true);
    });

    test.each(['formula', 'cask'] as const)(
        'a %s update renews the receipt on a new copy',
        async (by) => {
            // Given - the old package still matches its receipt
            const one = walk(by);
            const { dev } = one;
            await one.seed('remove');
            const before = await recordOf(dev.shelf, context, tool);
            await dev.shelf.aged(context);
            const [upgraded] = await dev.command(...updating(tool));
            expect(upgraded).toBe(0);

            // Then - only the replacement receipt can authorize the uninstall
            const after = await recordOf(dev.shelf, context, tool);
            expect(after?.receipts).not.toStrictEqual(before?.receipts);
            const firstAttempt = await one.attempt('remove');
            expect(firstAttempt).toBe(true);
            expect(one.present(requirements(by)[0] ?? '')).toBe(false);
        },
    );

    test('show checks every current requirement even without an install record', async () => {
        // Given - the owner has provided every package
        const one = walk('apt');
        one.supply('tool');
        one.supply('tool-data');

        // Then - completion grants no removal rights
        const [, shown] = await one.dev.command('plugins', 'show', '--on', 'dev', tool);
        expect(shown).toContain('"installed":true');
        await one.dev.command(...removal(tool));
        expect(one.present('tool')).toBe(true);
    });

    test('two plugins in one install may need the same new package', async () => {
        // Given - neither plugin has yet installed its requirements
        const one = walk('apt');
        const other = '@fleet/other';
        one.beside.set(other, one.file);

        // Then - both finish and only the command that actually installed a package holds its receipt
        const [exit, , error] = await one.dev.command(...installing(tool, other));
        expect([exit, error]).toStrictEqual([0, '']);
        const rows = await Promise.all(
            [tool, other].map(async (name) => await recordOf(one.dev.shelf, context, name)),
        );
        expect(
            rows.flatMap((row) => row?.receipts ?? []).map((receipt) => receipt.name),
        ).toStrictEqual(['tool', 'tool-data']);
        await one.dev.command(...removal(tool));
        expect(one.present('tool')).toBe(true);
        expect(one.present('git')).toBe(true);
    });

    test('a held Debian package still satisfies a current requirement', async () => {
        // Given - the owner has selected a hold on a fully installed package
        const { dev, root } = bench();
        root.dpkg('plain', 'hold ok installed');

        // Then - it is present without any permission for Spwn to remove it
        const [, shown] = await dev.command('plugins', 'show', '--on', 'dev', 'plain');
        expect(shown).toContain('"installed":true');
        expect(root.ran).toStrictEqual([]);
    });

    test('an unreadable formula list cannot prove that a new install is needed', async () => {
        // Given - the command returned an error sentence on a successful exit
        const one = walk('formula');
        one.supply('jq');
        const { run } = one.dev;
        Object.defineProperty(one.dev, 'run', {
            value: async (...args: Parameters<typeof run>) =>
                wordsOf(args).join(' ') === 'brew list --formula'
                    ? { exit: 0, output: 'cannot read formula directory' }
                    : await run(...args),
        });

        // Then - a failed inventory stops planning and the owner's package stays
        const [exit] = await one.dev.command(...installing(tool));
        expect(exit).not.toBe(0);
        expect(one.trace.some((line) => line.includes('brew install '))).toBe(false);
        expect(one.present('jq')).toBe(true);
    });
});
