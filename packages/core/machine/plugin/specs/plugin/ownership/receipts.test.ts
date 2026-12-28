import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    bench,
    installing,
    laid,
    recordOf,
    removal,
    simulates,
    updating,
} from '../../../__tests__/plugin/bench.ts';
import { requirements, walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';
import { changed } from '../../../contract/documents.ts';

const tool = '@fleet/tool';
const plain = '@fleet/plain';
const context = background();

afterEach(settled);

describe('receipts', () => {
    test.each(['apt', 'formula', 'cask'] as const)(
        '%s reinstall between calls at the very same version',
        async (by) => {
            // Given - the replacement arrives without any intervening observation of absence
            const one = walk(by);
            await one.seed('remove');
            const name = requirements(by)[0] ?? '';
            one.replace(name);

            // Then - only the owner’s new copy of that package can be seen, and the answer explains why it stays
            const [exit, output] = await one.dev.command(...removal(tool));
            expect([exit, one.present(name)]).toStrictEqual([0, true]);
            expect(strict(output, changed).notices).toContain(
                `${tool}: left ${name}, the installed copy changed`,
            );
        },
    );

    test('r5.1 the owner reinstalls after an interrupted removal left residual configuration', async () => {
        // Given - the manager removes just the data package and leaves its configuration
        const clean = walk('apt');
        await clean.seed('remove');
        await clean.attempt('remove');
        const one = walk('apt');
        await one.seed('remove');
        one.inject(
            clean.trace.findIndex((line) => line.startsWith('apt-get remove ')) + 1,
            'residual',
        );
        const firstAttempt = await one.attempt('remove');
        expect(firstAttempt).toBe(false);
        expect(one.present('tool-data')).toBe(false);
        one.supply('tool-data');

        // Then - retrying the removal leaves the new copy
        const secondAttempt = await one.attempt('remove');
        expect(secondAttempt).toBe(true);
        expect(one.present('tool-data')).toBe(true);
    });

    test.each(['install', 'key'] as const)(
        'r5.2 a previously settled %s repair becomes stale',
        async (op) => {
            // Given - the package disappears before planning and the owner supplies it during refresh
            const one = walk('apt');
            await one.seed('remove');
            one.dev.held.delete('apt:tool');
            const control = walk('apt');
            await control.seed('remove');
            control.dev.held.delete('apt:tool');
            await control.attempt(op);
            const at = control.trace.indexOf('apt-get update -qq');
            expect(at).toBeGreaterThan(0);
            one.inject(at + 1, { owner: 'tool' });

            // Then - the old receipt cannot remove the replacement, whatever the repair answers
            await one.attempt(op);
            await one.attempt('remove');
            expect(one.present('tool')).toBe(true);
        },
    );

    test.each(['receipt read', 'failed delete'])(
        'r5.3 an empty removal followed by a replacement during %s',
        async (when) => {
            // Given - the recorded package is absent, and a cleanup can fail
            const { dev, root, shelf } = bench();
            const [started] = await dev.command(...installing('plain'));
            expect(started).toBe(0);
            root.hold('plain', false);
            const forget = shelf.delete.bind(shelf);
            let refuse = when === 'failed delete';
            shelf.delete = async (...args) => {
                if (refuse) {
                    throw new Error('disk full');
                }
                await forget(...args);
            };
            const { run } = dev;
            let supplied = false;
            Object.defineProperty(dev, 'run', {
                value: async (...args: Parameters<typeof run>) => {
                    const response = await run(...args);
                    if (wordsOf(args)[1] === '-ec' && !refuse && !supplied) {
                        supplied = true;
                        root.hold('plain', true);
                    }
                    return response;
                },
            });
            const [exit] = await dev.command(...removal('plain'));
            expect([exit === 0, supplied]).toStrictEqual([!refuse, !refuse]);
            refuse = false;
            if (root.held.get('plain') !== true) {
                root.hold('plain', true);
            }

            // Then - a retry cannot remove the owner’s package
            simulates(dev, 'plain');
            await dev.command(...removal('plain'));
            expect(root.held.get('plain')).toBe(true);
        },
    );

    test('r5.4 an owner replaces the first successful removal during a later failure', async () => {
        // Given - plain fails after tool was removed
        const one = walk('apt');
        const startedBoth = await one.attempt('install', true);
        expect(startedBoth).toBe(true);
        one.dev.fails.add('apt-get remove -y -qq plain');
        const { run } = one.dev;
        Object.defineProperty(one.dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                if (args[2] === 'remove' && args.at(-1) === 'plain' && one.dev.fails.size) {
                    one.supply('tool');
                    return { exit: 1, output: '' };
                }
                return await run(...args);
            },
        });
        const [removed] = await one.dev.command(...removal(tool, plain));
        expect(removed).not.toBe(0);
        expect(one.present('tool')).toBe(true);

        // Then - retry cannot delete the replacement
        one.dev.fails.clear();
        await one.dev.command(...removal(tool, plain));
        expect(one.present('tool')).toBe(true);
    });

    test('r5.5 a move that loses the read of its destination keeps the copy in use and its receipt', async () => {
        // Given - tool installed, then its plugin asks for one more package, and one read of dpkg is lost
        const { dev, root, shelf } = bench();
        simulates(dev, 'tool');
        const [started] = await dev.command(...installing('tool'));
        expect(started).toBe(0);
        const before = await recordOf(shelf, context, 'tool');
        const wanted = root.library.get('tool') ?? '';
        root.library.set('tool', wanted.replace('git]', 'git, other]'));
        const { run } = dev;
        let lost = false;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                if (
                    !lost &&
                    wordsOf(args)[0] === 'dpkg-query' &&
                    root.ran.at(-1)?.includes(' other=') === true
                ) {
                    lost = true;
                    return { exit: 2, output: '' };
                }
                return await run(...args);
            },
        });
        const move = ['plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt'];
        const [moved] = await dev.command(...move);
        expect([moved === 0, lost, root.held.get('tool')]).toStrictEqual([false, true, true]);
        const kept = await recordOf(shelf, context, 'tool');
        expect(kept?.receipts).toStrictEqual(before?.receipts);

        // Then - the retry ends the move, and a later owner reinstall survives the removal
        const [retried] = await dev.command(...move);
        expect(retried).toBe(0);
        root.hold('tool', true);
        simulates(dev, 'other');
        const [removed] = await dev.command(...removal('tool'));
        expect([removed, root.held.get('tool')]).toStrictEqual([0, true]);
    });

    test('an old record gives the exact manual command and no removal right', async () => {
        // Given - a row written before receipts
        const { dev, root, shelf } = bench();
        root.hold('plain', true);
        shelf.lay('plain on dev', laid('plain'));
        simulates(dev, 'plain');

        // Then - both say why it stays, the removal names the command, and neither runs it
        const [, plan] = await dev.command('plugins', 'plan', '--on', 'dev', 'plain');
        const [exit, output] = await dev.command(...removal('plain'));
        expect([exit, root.ran, root.held.get('plain')]).toStrictEqual([0, [], true]);
        expect(
            [plan, output].map((shown) => [
                shown.includes('no receipt'),
                shown.includes('apt-get remove plain'),
            ]),
        ).toStrictEqual([
            [true, false],
            [true, true],
        ]);
    });

    test('a late replacement between simulation and authorization is protected', async () => {
        // Given - the simulation can still see the original copy
        const { dev, root } = bench();
        await dev.command(...installing('plain'));
        simulates(dev, 'plain');
        root.authorizing = () => {
            root.hold('plain', true);
        };

        // Then - the actual step checks again and explains the refusal
        const [, out, error] = await dev.command(...removal('plain'));
        expect(root.held.get('plain')).toBe(true);
        expect(out + error).toContain('plain');
        expect(out + error).toContain('changed');
    });

    test.each([true, false])(
        'an update refreshes matching receipts only, original copy present %p',
        async (original) => {
            // Given - the same upgrade over either Spwn’s copy or an outside replacement
            const one = walk('apt');
            await one.seed('remove');
            const before = await recordOf(one.dev.shelf, context, tool);
            if (!original) {
                one.replace('tool');
            }
            one.dev.archive.set('tool', '2.0');
            await one.dev.shelf.aged(context);
            const [upgraded] = await one.dev.command(...updating(tool));
            expect(upgraded).toBe(0);
            const after = await recordOf(one.dev.shelf, context, tool);

            // Then - only an update of Spwn’s copy grants a fresh receipt
            expect(after?.receipts).not.toStrictEqual(before?.receipts);
            const taken = await one.attempt('remove');
            expect(taken).toBe(true);
            expect(one.present('tool')).toBe(!original);
            expect(one.present('git')).toBe(true);
        },
    );

    test.each([1, 2, 'throw', 'malformed'])(
        'dpkg-query %s cannot prove absence',
        async (failure) => {
            // Given - the package is already present and dpkg cannot report it
            const { dev, root } = bench();
            root.hold('plain', true);
            const { run } = dev;
            Object.defineProperty(dev, 'run', {
                value: async (...args: Parameters<typeof run>) => {
                    if (wordsOf(args)[0] !== 'dpkg-query') {
                        return await run(...args);
                    }
                    if (failure === 'throw') {
                        throw new Error('offline');
                    }
                    return typeof failure === 'number'
                        ? { exit: failure, output: '' }
                        : { exit: 0, output: 'bad status' };
                },
            });

            // Then - planning fails closed
            const [exit] = await dev.command(...installing('plain'));
            expect(exit).not.toBe(0);
            expect(root.ran).toStrictEqual([]);
            expect(root.held.get('plain')).toBe(true);
        },
    );

    test('an unreadable receipt leaves the package and names the reason', async () => {
        // Given - the copy is present, but its metadata cannot be read
        const { dev, root } = bench();
        await dev.command(...installing('plain'));
        simulates(dev, 'plain');
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) =>
                wordsOf(args)[1] === '-ec' ? { exit: 1, output: '' } : await run(...args),
        });

        // Then - no removal reaches apt
        const [exit, out] = await dev.command(...removal('plain'));
        expect([exit, root.held.get('plain')]).toStrictEqual([0, true]);
        expect(out).toContain('plain');
        expect(out).toContain('unreadable');
    });
});
