import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf, removal } from '../../../__tests__/plugin/bench.ts';
import { requirements, walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';

const tool = '@fleet/tool';
const context = background();

afterEach(settled);

describe('commands', () => {
    test.each([
        [false, false, true],
        [true, false, false],
        [true, true, true],
        [false, true, true],
    ])(
        'testARecordIsKeptUnlessTheRunFailedWholeUninterrupted: failed %p, interrupted %p, kept %p',
        async (failed, interrupted, expected) => {
            // Given - an unsuccessful step or an interruption before verification
            const { dev, root, shelf } = bench();
            const step = 'apt-get install -y -qq --no-remove plain=1.0';
            if (interrupted) {
                root.unsupervised = step;
            } else if (failed) {
                root.fails = step;
            }

            // Then - only a completed step with proof can confer a removal right
            await dev.command(...installing('plain'));
            const record = await recordOf(shelf, background(), 'plain');
            expect(record !== undefined).toBe(expected);
            expect(record?.added ?? []).toStrictEqual(failed || interrupted ? [] : ['plain']);
        },
    );

    test.each(['apt', 'formula', 'cask'] as const)(
        'a successful %s no-op cannot claim a package supplied at the command',
        async (by) => {
            // Given - the package appears after the last check, and the manager returns success without installing anything
            const one = walk(by);
            const name = requirements(by)[0] ?? '';
            const { run } = one.dev;
            Object.defineProperty(one.dev, 'run', {
                value: async (...args: Parameters<typeof run>) => {
                    const [, ...words] = args;
                    if (words.includes('install') && words.at(-1)?.split('=')[0] === name) {
                        one.supply(name);
                        return { exit: 0, output: '' };
                    }
                    return await run(...args);
                },
            });

            // Then - no receipt is issued and the owner keeps the package
            await one.dev.command(...installing(tool));
            const record = await recordOf(one.dev.shelf, context, tool);
            const [, out] = await one.dev.command(...removal(tool));
            expect(record?.receipts?.some((receipt) => receipt.name === name) ?? false).toBe(false);
            expect(one.present(name)).toBe(true);
            expect(out).toContain(name);
        },
    );

    test('each Homebrew command checks its own receipt after the preceding uninstall', async () => {
        // Given - the second formula changes while the first is being uninstalled
        const one = walk('formula');
        const { dev } = one;
        const other = '@fleet/rg';
        one.beside.set(other, one.file.replace('brew: jq', 'brew: rg'));
        const [started] = await dev.command(...installing(tool, other));
        expect(started).toBe(0);
        expect(one.present('rg')).toBe(true);
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                const result = await run(...args);
                if (args.includes('uninstall') && args.at(-1) === 'jq') {
                    one.replace('rg');
                }
                return result;
            },
        });

        // Then - the first is gone, the second is named and protected on both attempts
        const [, out, error] = await dev.command(...removal(tool, other));
        expect(out + error).toContain('rg');
        expect(out + error).toContain('changed');
        await dev.command(...removal(tool, other));
        expect([one.present('jq'), one.present('rg')]).toStrictEqual([false, true]);
    });

    test('an absent requirement makes show and a zero-step verification fail even for a settled row', async () => {
        // Given - the package disappears between planning and execution
        const one = walk('apt');
        await one.seed('remove');
        const { dev } = one;
        const key = dev.part.keys?.find((item) => item.name === 'plugins');
        const plan = await key?.prepare?.(context, dev, JSON.stringify([tool]), []);
        expect(plan?.steps).toStrictEqual([]);
        dev.held.delete('apt:tool-data');

        // Then - live inventory determines both answers
        const result = await plan?.carry?.(context, async () => ({ exit: 1, output: '' }));
        expect(result?.[1]?.message).toContain('tool-data');
        const [, shown] = await dev.command('plugins', 'show', '--on', 'dev', tool);
        expect(shown).toContain('"installed":false');
        expect(one.present('git')).toBe(true);
    });

    test('a formula path in a warning is not an install summary', async () => {
        // Given - the package appears just before a successful no-op
        const one = walk('formula');
        const { run } = one.dev;
        Object.defineProperty(one.dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                if (args.includes('install')) {
                    one.supply('jq');
                    return {
                        exit: 0,
                        output: 'Warning: /opt/homebrew/Cellar/jq/1.0: already installed',
                    };
                }
                return await run(...args);
            },
        });

        // Then - that message cannot authorize a later removal
        const [exit] = await one.dev.command(...installing(tool));
        const [removed] = await one.dev.command(...removal(tool));
        expect([exit, removed, one.present('jq')]).toStrictEqual([0, 0, true]);
    });

    test('a cask summary without a Homebrew badge still identifies a new install', async () => {
        // Given - the machine disables emoji in Homebrew output
        const one = walk('cask');
        const { run } = one.dev;
        Object.defineProperty(one.dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                const ran = await run(...args);
                return { ...ran, output: ran.output.replace('🍺  ', '') };
            },
        });

        // Then - a successful install and removal take the new copy back
        const [exit] = await one.dev.command(...installing(tool));
        const [removed] = await one.dev.command(...removal(tool));
        expect([exit, removed, one.present('zed')]).toStrictEqual([0, 0, false]);
    });
});
