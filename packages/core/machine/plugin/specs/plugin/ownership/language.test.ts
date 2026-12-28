import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf, removal, updating } from '../../../__tests__/plugin/bench.ts';
import { requirements, walk } from '../../../__tests__/plugin/ownership/walk.adapter.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';

const context = background();
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n        brew: jq\n";

// value: a run whose answer Spwn reads: what a manager holds or would remove, what an install brought, and a receipt.
const read =
    /^(?:apt-cache|apt-get (?:-V|-s|install)|brew (?:info|list --formula|uses)|dpkg-query|env HOMEBREW\S+ \S+ brew (?:install|upgrade)|\/bin\/sh -ec) /u;

describe('language', () => {
    afterEach(settled);

    // invariant: a machine in another language is one like any other: what Spwn reads of a manager is asked in English.
    test.each(['apt', 'formula', 'cask'] as const)(
        'on a machine in French, %s gives a receipt, an update and a removal as in English',
        async (by) => {
            // Given - a machine whose programs print French, and every run it is asked as it is worded
            const one = walk(by);
            const { dev } = one;
            const { run } = dev;
            const asked: string[] = [];
            dev.french = true;
            Object.defineProperty(dev, 'run', {
                value: async (...args: Parameters<typeof run>) => {
                    const [, ...words] = args;
                    asked.push(words.join(' '));
                    return await run(...args);
                },
            });

            // When - the plugin is installed, updated from a newer archive, then removed
            const [installed] = await dev.command(...installing('@fleet/tool'));
            const first = await recordOf(dev.shelf, context, '@fleet/tool');
            dev.archive.set('tool', '1.1');
            const [updated] = await dev.command(...updating('@fleet/tool'));
            const [removed] = await dev.command(...removal('@fleet/tool'));

            // Then - it held a receipt, its package is gone, and no read was asked in the language of the machine
            const [name = ''] = requirements(by);
            expect([installed, updated, removed]).toStrictEqual([0, 0, 0]);
            expect(first?.receipts?.some((receipt) => receipt.name === name)).toBe(true);
            expect(one.present(name)).toBe(false);
            expect(asked.filter((line) => read.test(line))).toStrictEqual([]);
        },
    );

    // invariant: an install runs the scripts of the package, so its messages alone change: its sort order, its
    // encoding and the rest of its language stay the machine's. A read runs none, and is asked whole in C.
    test('the root step of an install says its one change of language in the words the plan shows', async () => {
        // Given - the plan of a package of apt
        const dev = inWorld('linux', {
            beside: new Map([['@fleet/tool', tool]]),
            store: true,
        });
        const key = dev.part.keys?.find((one) => one.name === 'plugins');

        // When - it is planned by a Machinefile
        const plan = await key?.prepare?.(context, dev, '["@fleet/tool"]', []);

        // Then - the messages are asked in English, and no part of the locale is set or taken away
        const install = plan?.steps.find((one) => one.does().includes('install tool'));
        expect(install?.run().slice(0, 5)).toStrictEqual([
            '/usr/bin/env',
            'LANGUAGE=C',
            'apt-get',
            'install',
            '-y',
        ]);
    });
});
