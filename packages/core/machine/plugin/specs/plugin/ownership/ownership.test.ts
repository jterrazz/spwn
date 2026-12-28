import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf } from '../../../__tests__/plugin/bench.ts';
import { holding } from '../../../__tests__/plugin/keyed.ts';
import { requirements, walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';
import type {
    Fault,
    Manager,
    Operation,
} from '../../../__tests__/plugin/ownership/walk.adapter.ts';

const managers: readonly Manager[] = ['apt', 'formula', 'cask'];
const operations: readonly Operation[] = ['install', 'key', 'move', 'repair', 'remove', 'drop'];

async function control(by: Manager, op: Operation) {
    const clean = walk(by);
    await clean.seed(op);
    const success = await clean.attempt(op);
    expect(success).toBe(true);
    const calls = [...clean.trace];
    expect(calls.length).toBeGreaterThan(0);
    await clean.finish();
    return calls;
}

async function exercise(by: Manager, op: Operation, at: number, fault: Fault) {
    const one = walk(by);
    await one.seed(op);
    one.inject(at, fault);
    const success = await one.attempt(op);
    expect(one.trace.length).toBeGreaterThanOrEqual(at);
    await one.finish(false, true);
    return success;
}

describe('ownership', () => {
    afterEach(settled);

    test.each(managers.flatMap((by) => operations.map((op) => [by, op] as const)))(
        '%s %s at every call',
        async (by, op) => {
            // Given - the ordered calls of a healthy run on a new machine
            const calls = await control(by, op);
            const issues: Fault[] = [
                'fail',
                'throw',
                ...requirements(by).map((owner) => ({ owner })),
            ];

            // Then - every single interruption preserves the owner’s packages through retry and removal
            let checked = 0;
            for (const [index, call] of calls.entries()) {
                for (const issue of issues) {
                    try {
                        await exercise(by, op, index + 1, issue);
                        checked += 1;
                    } catch (error) {
                        throw new Error(
                            `${by} ${op} #${index + 1} ${call} ${JSON.stringify(issue)}`,
                            { cause: error },
                        );
                    }
                }
            }
            expect(checked).toBe(calls.length * issues.length);
        },
    );

    test.each(['install', 'key'] as const)(
        'r4.1 second put fails before %s starts either plugin',
        async (op) => {
            // Given - the same two-plugin plan through both entry points
            const clean = walk('apt');
            const initial = await clean.attempt(op, true);
            expect(initial).toBe(true);
            const first = clean.trace.indexOf('put');
            const second = clean.trace.indexOf('put', first + 1);
            expect(second).toBeGreaterThan(first);
            const one = walk('apt');
            one.inject(second + 1, 'fail');

            // Then - neither package was installed and the owner can supply tool safely
            const result = await one.attempt(op, true);
            expect(result).toBe(false);
            expect([...one.ours]).toStrictEqual([]);
            one.supply('tool');
            await one.finish(true);
        },
    );

    test.each(['apt', 'cask'] as const)(
        'r4.2 %s first addition appears during the last lookup or write',
        async (by) => {
            // Given - no earlier step can trigger a second check
            const calls = await control(by, 'install');
            const at =
                by === 'apt'
                    ? calls.indexOf('put')
                    : calls.findLastIndex((line) => line.startsWith('brew info '));

            // Then - no receipt covers it, and the owner keeps the package through retry and removal
            expect(at).toBeGreaterThan(0);
            const name = by === 'apt' ? 'tool' : 'zed';
            const one = walk(by);
            one.inject(at + 1, { owner: name });
            await one.attempt('install');
            const record = await recordOf(one.dev.shelf, background(), '@fleet/tool');
            expect(record?.added ?? []).not.toContain(name);
            await one.finish(false, true);
            expect(one.present(name)).toBe(true);
        },
    );

    test('r4.3 a failed cask probe cannot divert an existing actionlint formula to mise', async () => {
        // Given - only the first cask inventory on a Mac with both managers fails
        const dev = holding('bare macos', {}, ['brew', 'mise', 'formula:actionlint']);
        const { run } = dev;
        let failed = false;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                const words = wordsOf(args);
                if (!failed && words.join(' ') === 'brew list --cask') {
                    failed = true;
                    return { exit: 100, output: '' };
                }
                return await run(...args);
            },
        });

        // Then - a retry stays with Homebrew
        const command = installing('@spwn/actionlint');
        const [first] = await dev.command(...command);
        const [again] = await dev.command(...command);
        expect(first).not.toBe(0);
        expect(again).toBe(0);
        expect([...dev.held].filter((one) => one.includes('actionlint'))).toStrictEqual([
            'formula:actionlint',
        ]);
    });

    test('a Mac without brew can bootstrap it and verify a deferred formula', async () => {
        // Given - neither Homebrew nor the requested formula is present
        const dev = holding('bare macos', {
            '@fleet/tool':
                "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        brew: jq\n",
        });
        dev.packages.add('https://github.com/Homebrew/brew/releases/latest/download/Homebrew.pkg');

        // Then - a missing executable permits a real bootstrap in the model
        const [exit] = await dev.command(...installing('@fleet/tool'));
        expect(exit).toBe(0);
        expect(dev.held.has('formula:jq')).toBe(true);
    });

    test('r4.4 a single failed read before tool-data cannot settle a move without it', async () => {
        // Given - the last read before tool-data fails once and settlement can read again
        const calls = await control('apt', 'move');
        const step = calls.findIndex((line) =>
            line.startsWith('apt-get install -y -qq --no-remove tool-data='),
        );
        const at = calls.slice(0, step).findLastIndex((line) => line.startsWith('dpkg-query'));

        // Then - the retry supplies the whole destination
        expect(at).toBeGreaterThan(0);
        const success = await exercise('apt', 'move', at + 1, 'fail');
        expect(success).toBe(false);
    });

    test('r4.5 interrupted removal leaves Spwn’s residual configuration repairable', async () => {
        // Given - removing both packages leaves tool and the configuration of tool-data
        const calls = await control('apt', 'remove');
        const at = calls.findIndex((line) => line.startsWith('apt-get remove '));

        // Then - a retry can repair all requirements without taking the owner’s git
        expect(at).toBeGreaterThan(0);
        const success = await exercise('apt', 'remove', at + 1, 'residual');
        expect(success).toBe(false);
    });

    test.each(managers)('%s command success alone cannot certify installation', async (by) => {
        // Given - the manager reports success without supplying the requested package
        const calls = await control(by, 'install');
        const at = calls.findIndex(
            (line) => line.includes(' install ') && !/ -s | --print-uris | --dry-run /u.test(line),
        );

        // Then - the final inventory refuses success
        expect(at).toBeGreaterThan(0);
        const success = await exercise(by, 'install', at + 1, 'omit');
        expect(success).toBe(false);
    });
});
