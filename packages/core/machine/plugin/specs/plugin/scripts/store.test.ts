import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf, removal, updating } from '../../../__tests__/plugin/bench.ts';
import { folder, inWorld } from '../../../__tests__/plugin/store.ts';
import { scriptOf } from '../../../internal/domain/handed.ts';

const context = background();

// value: what a Machinefile that names Git plans on the machine.
async function wanting(dev: ReturnType<typeof inWorld>) {
    const plan = await dev.part.keys
        ?.find((one) => one.name === 'plugins')
        ?.prepare?.(context, dev, '["@spwn/git"]', []);
    if (plan === undefined) {
        throw new Error('no key plans plugins');
    }
    return plan;
}

describe('store', () => {
    afterEach(settled);

    // invariant: on Linux, Git is APT's: a Machinefile that names it plans no script, and its record holds the package.
    test('the Git a Machinefile names on Linux is installed by APT as root, and by no script', async () => {
        // Given - the shipped manifest on a new Ubuntu
        const dev = inWorld('linux');

        // When - the key is planned and carried
        const plan = await wanting(dev);
        const git = plan.steps.filter((one) => one.does().includes('git'));
        const carried = await plan.carry?.(context, async (rooted, step) => {
            const ran = await dev.run(rooted, ...step.run());
            return { errors: '', ...ran };
        });

        // Then - one admin step of apt-get, a receipt, and nothing left to plan
        const record = await recordOf(dev.shelf, context, '@spwn/git');
        const again = await wanting(dev);
        expect(git.map((one) => [one.run()[2], one.root(), one.unknown()[1]])).toStrictEqual([
            ['apt-get', true, false],
        ]);
        expect(carried?.[1]).toBeUndefined();
        expect([record?.way, record?.added]).toStrictEqual(['apt', ['git']]);
        expect(again.steps).toStrictEqual([]);
    });

    test.each([
        ['bun', 'linux'],
        ['bun', 'macos'],
        ['git', 'macos'],
        ['hyperframes-chrome', 'linux'],
        ['hyperframes-chrome', 'macos'],
        ['hyperframes-quiet', 'linux'],
        ['hyperframes-quiet', 'macos'],
        ['ohmyzsh', 'linux'],
        ['ohmyzsh', 'macos'],
        ['qmd', 'linux'],
        ['rustup', 'macos'],
        ['starship', 'linux'],
        ['uv', 'linux'],
    ] as const)(
        '%s on %s runs only the reviewed installer and claims no packages',
        async (plugin, os) => {
            // Given - the shipped manifest on a new guest
            const dev = inWorld(os === 'macos' ? 'bare macos' : os);
            if (os === 'macos') {
                dev.held.add('brew');
                dev.held.add('path:/bin/zsh');
                dev.held.add('path:/System/Library/Fonts');
            }
            const name = `@spwn/${plugin}`;
            const body = readFileSync(join(folder, plugin, 'scripts/install.sh'), 'utf8');
            const key = dev.part.keys?.find((one) => one.name === 'plugins');
            const plan = await key?.prepare?.(context, dev, JSON.stringify([name]), []);
            const step = plan?.steps.find((one) => scriptOf(one).toString() === body);

            // When - installed twice, updated and removed
            const first = await dev.command(...installing(name));
            const installed = await recordOf(dev.shelf, context, name);
            const second = await dev.command(...installing(name));
            const update = await dev.command(...updating(name));
            const removed = await dev.command(...removal(name));

            // Then - every installer warns about unknown writes and owns no file
            expect([step?.run()[0], step?.files(), step?.unknown()]).toStrictEqual([
                '/bin/sh',
                [],
                ['it runs a script, whose writes are not declared', true],
            ]);

            // Then - the installer ran once, no removal rights were inferred and the record is gone
            expect(
                [first, second, update, removed].map(([exit, , error]) => [exit, error]),
            ).toStrictEqual([
                [0, ''],
                [0, ''],
                [0, ''],
                [0, ''],
            ]);
            expect([
                dev.ran.filter((line) => line.endsWith(`/bin/sh -c ${body}`)).length,
                installed?.added,
                await recordOf(dev.shelf, context, name),
            ]).toStrictEqual([1, [], undefined]);
        },
    );
});
