import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import type { System } from '../../../__tests__/plugin/world.adapter.ts';
import { planned, shown } from '../../../contract/documents.ts';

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
    const all = exit === 0 ? strict(output, planned).steps : [];
    const steps = all.filter((step) => !step.does.startsWith('link bun in '));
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

    // invariant: a plugin of a manager the machine lacks is shown as one that is not installed, as its plan brings it.
    test.each(lacking)(
        'a fresh %s shows a tool of `%s` as not installed, without %s',
        async (os, line) => {
            // Given - a machine that lacks the manager of the tool
            const manifest = `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${line}\n`;
            const dev = inWorld(os, { beside: new Map([[tool, manifest]]), store: true });

            // When - the tool is shown
            const [exit, output, error] = await dev.command('plugins', 'show', '--on', 'dev', tool);

            // Then - it is shown, or its manager refused by name as its plan refuses it, never a list that cannot be read
            expect(error).not.toContain('cannot read package inventory');
            expect(exit === 0 && strict(output, shown).installed).toBe(false);
        },
    );

    // invariant: Homebrew alone is brought to a Mac unasked, so what it installs is shown before it is there.
    test.each(['brew: tool', 'cask: tool'])(
        'a Mac with no Homebrew shows a tool of `%s`',
        async (line) => {
            // Given - a Mac with no Homebrew
            const manifest = `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${line}\n`;
            const dev = inWorld('bare macos', { beside: new Map([[tool, manifest]]), store: true });

            // Then - the tool is shown, and nothing says it is there
            const [exit, output, error] = await dev.command('plugins', 'show', '--on', 'dev', tool);
            expect([exit, error]).toStrictEqual([0, '']);
            expect(strict(output, shown).installed).toBe(false);
        },
    );
});
