import {
    installing,
    planning,
    removal,
} from '../../../packages/core/machine/plugin/specs/plugin/__setup__/asked.ts';
import { leaving, opened, patience } from './__setup__/ubuntu.ts';
import type { Box } from './__setup__/ubuntu.ts';

// value: one plugin of the store for each way it installs on Linux, a light one of each, the command it gives, and what
// a login finds of that command once the plugin is removed: a removal does not reverse what a script wrote.
const sample = [
    ['apt', '@spwn/fd', 'fdfind', ''],
    ['a script of the store', '@spwn/starship', 'starship', '/home/guest/.local/bin/starship\n'],
    ['mise', '@spwn/actionlint', 'actionlint', ''],
    ['uv', '@spwn/browser-use', 'browser-use', ''],
    ['bun', '@spwn/ccusage', 'ccusage', ''],
] as const;

function steps(plan: string): unknown {
    const read: unknown = JSON.parse(plan);
    return typeof read === 'object' && read !== null && 'steps' in read ? read.steps : read;
}

let held: Promise<Box> | undefined;

// value: the one Ubuntu of this file, opened by the first test that asks for it.
async function here(): Promise<Box> {
    held ??= opened();
    return await held;
}

describe('store.guest', () => {
    afterAll(async () => {
        const box = await held;
        box?.close();
    }, leaving);

    test.each([...sample])(
        'a plugin installed from its real source by %s in a fresh Ubuntu, %s, starts, is planned no more, and is removed',
        async (_way, plugin, command, left) => {
            // Given - an Ubuntu where the command is not found
            const box = await here();
            const before = await box.typed(`command -v ${command}`);
            expect(before.output).toBe('');

            // When - the owner installs the plugin, and asks its plan again
            const [exit, , refused] = await box.dev.command(...installing(plugin));
            const [, planned] = await box.dev.command(...planning(plugin));
            const version = await box.typed(`${command} --version`);

            // Then - the command answers a version, and nothing is left to do
            expect([refused, exit]).toStrictEqual(['', 0]);
            expect([version.exit, /\d+\.\d+/u.test(version.output)]).toStrictEqual([0, true]);
            expect(steps(planned)).toStrictEqual([]);

            // When - the owner removes it
            const [gone, , kept] = await box.dev.command(...removal(plugin));
            const after = await box.typed(`command -v ${command}`);

            // Then - a login finds the command no more, unless a script wrote it
            expect([kept, gone, after.output]).toStrictEqual(['', 0, left]);
        },
        patience,
    );
});
