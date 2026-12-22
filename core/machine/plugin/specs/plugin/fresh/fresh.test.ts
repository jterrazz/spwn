import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { planned } from '../../../contract/documents.ts';
import { inWorld, planOf } from '../__setup__/store.ts';
import type { System } from '../__setup__/world.adapter.ts';

const tool = '@fleet/tool';

// value: the way a tool names each manager, the plugin that brings it, and whether a file has to name that plugin.
const managers: readonly (readonly [string, string, boolean])[] = [
    ['uv: tool', '@spwn/uv', true],
    ['bun: tool', '@spwn/bun', true],
    ['mise: node', '@spwn/mise', true],
];
const apple: readonly (readonly [string, string, boolean])[] = [
    ['brew: tool', '@spwn/homebrew', false],
    ['cask: tool', '@spwn/homebrew', false],
    ["mas: '424390742'", '@spwn/mas', true],
];

// value: every manager a machine lacks as it is made, by its system.
const lacking: readonly (readonly [System, string, string, boolean])[] = [
    ...(['linux', 'macos', 'bare macos'] as const).flatMap((os) =>
        managers.map((one) => [os, ...one] as const),
    ),
    ...apple.map((one) => ['bare macos', ...one] as const),
];

// value: the plan of a file on a fresh machine: its refusal, the plugins of its steps and the last thing it does.
async function planOn(os: System, line: string, file: readonly string[]) {
    const manifest = `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${line}\n`;
    const dev = inWorld(os, { beside: new Map([[tool, manifest]]), store: true });
    const [exit, output, error] = await planOf(dev, ...file);
    const steps = exit === 0 ? strict(output, planned).steps : [];
    const last = steps.at(-1);
    return {
        before: steps.slice(0, -1).map((step) => step.plugin),
        checked: last?.plugin === tool && last.does.includes(', checked once '),
        error,
    };
}

afterEach(settled);

describe('fresh', () => {
    // invariant: a manager a fresh machine lacks is brought before what needs it, wherever the file names its plugin,
    // and is never asked what it holds before it is there.
    test.each(lacking)(
        'a fresh %s plans a tool of `%s` with %s, named before it or after',
        async (os, line, bringer) => {
            // Given - the two files a person may write, each for a machine of its own
            const plans = [
                await planOn(os, line, [bringer, tool]),
                await planOn(os, line, [tool, bringer]),
            ];

            // Then - both install the manager first, and check the tool once it is there
            for (const plan of plans) {
                if (!plan.before.includes(bringer)) {
                    throw new Error(`${bringer} is not brought first: ${JSON.stringify(plan)}`);
                }
            }
            expect(plans.map(({ checked, error }) => [checked, error])).toStrictEqual([
                [true, ''],
                [true, ''],
            ]);
        },
    );

    // invariant: a file that names no plugin for the manager is refused in words that say so; Homebrew alone is brought
    // to a Mac unasked.
    test.each(lacking)(
        'a fresh %s asked for a tool of `%s` alone is told of %s: %s',
        async (os, line, bringer, asked) => {
            // Given - a file that names the tool and nothing beside it
            const { before, error } = await planOn(os, line, [tool]);

            // Then - the plan refuses the manager by its name, or brings it
            expect([
                error.startsWith('plugins.no-manager: '),
                before.includes(bringer),
            ]).toStrictEqual([asked, !asked]);
        },
    );
});
