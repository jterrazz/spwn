import { settled } from '@spwn/test/double';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fleet, released } from '../__setup__/machines.ts';

const machine = join(import.meta.dir, '../../../machine');

// value: a list under `publishes:` of a brick's declaration, by its name, empty when it has none.
function published(lines: readonly string[], list: string): readonly string[] {
    const start = lines.indexOf(`    ${list}:`);
    if (start === -1 || !lines.slice(0, start).includes('publishes:')) {
        return [];
    }
    const items = lines.slice(start + 1);
    const end = items.findIndex((line) => !line.startsWith('        - '));
    return items
        .slice(0, end === -1 ? items.length : end)
        .map((line) => line.slice('        - '.length));
}

// value: each brick of the Machine space that publishes calls, with its calls, the ones it declares far, the ones
// whose `here` it declares, and the ones it owes.
function declarations(): readonly (readonly [
    string,
    readonly string[],
    readonly string[],
    readonly string[],
    readonly string[],
])[] {
    return readdirSync(machine)
        .filter((brick) => existsSync(join(machine, brick, 'brick.yaml')))
        .toSorted()
        .map((brick) => {
            const lines = readFileSync(join(machine, brick, 'brick.yaml'), 'utf8').split('\n');
            return [
                brick,
                published(lines, 'calls'),
                published(lines, 'far'),
                published(lines, 'here'),
                published(lines, 'owed'),
            ] as const;
        });
}

afterEach(settled);

describe('declared', () => {
    afterEach(released);

    test('each brick of the Machine space declares far the calls the composed core answers a paired Mac, and their here, no more and no less', async () => {
        // Given - the composed core, and each brick's declaration
        const on = await fleet([]);
        const metas = new Map(on.calls.map((one) => [one.meta().name, one.meta()]));

        // When - each brick's composed calls are read for whether they are far and hold a here
        const composed = declarations().map(([brick, calls]) => {
            const held = calls.filter((call) => metas.has(call));
            return [
                brick,
                held.filter((call) => metas.get(call)?.far === true).toSorted(),
                held.filter((call) => metas.get(call)?.here !== undefined).toSorted(),
            ];
        });

        // Then - each is what the brick declares under publishes, and no brick declares far or here a call not its own
        expect(composed).toStrictEqual(
            declarations().map(([brick, calls, far, here]) => [
                brick,
                far.filter((call) => metas.has(call) && calls.includes(call)).toSorted(),
                here.filter((call) => metas.has(call) && calls.includes(call)).toSorted(),
            ]),
        );
        expect(
            declarations().flatMap(([brick, calls, far, here, owed]) =>
                [...far, ...here]
                    .filter((call) => !calls.includes(call) && !owed.includes(call))
                    .map((call) => `${brick}: ${call}`),
            ),
        ).toStrictEqual([]);
    });

    test('every call a brick of the Machine space publishes is one the composed core answers, hypervisor.show among them', async () => {
        // Given - the composed core, and each brick's declaration
        const on = await fleet([]);
        const names = new Set(on.calls.map((one) => one.meta().name));

        // When - each brick's published calls are looked up among the composed ones
        const unanswered = declarations().flatMap(([brick, calls]) =>
            calls.filter((call) => !names.has(call)).map((call) => `${brick}: ${call}`),
        );

        // Then - none is missing, and the hypervisor's read is composed
        expect([unanswered, names.has('hypervisor.show')]).toStrictEqual([[], true]);
    });

    test('the plugin brick declares no far call: every call of the plugins is answered to This Mac alone', () => {
        // Given - the plugin brick's declaration
        const plugin = declarations().find(([brick]) => brick === 'plugin');

        // Then - it publishes calls, and none far
        expect([(plugin?.[1].length ?? 0) > 0, plugin?.[2]]).toStrictEqual([true, []]);
    });
});
