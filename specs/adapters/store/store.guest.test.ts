import {
    installing,
    planning,
    removal,
} from '../../../packages/core/machine/plugin/__tests__/plugin/asked.ts';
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
    if (typeof read !== 'object' || read === null || !('steps' in read)) {
        throw new Error(`Missing steps in the installation plan: ${plan}`);
    }
    return read.steps;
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
            expect([before.exit, before.output]).toStrictEqual([1, '']);

            // When - the owner installs the plugin, asks for a fresh plan, starts the command and removes it
            const [exit, , refused] = await box.dev.command(...installing(plugin));
            const [status, planned, error] = await box.dev.command(...planning(plugin));
            const version = await box.typed(`${command} --version`);
            const [gone, , kept] = await box.dev.command(...removal(plugin));
            const after = await box.typed(`command -v ${command}`);

            // Then - a working install needs no more steps and only a script's own file survives removal
            expect([exit, refused, status, error, steps(planned)]).toStrictEqual([
                0,
                '',
                0,
                '',
                [],
            ]);
            expect(version.exit).toBe(0);
            expect(version.output).toMatch(/\d+\.\d+\.\d+/u);
            expect([gone, kept, after.exit, after.output]).toStrictEqual([
                0,
                '',
                left === '' ? 1 : 0,
                left,
            ]);
        },
        patience,
    );
});
