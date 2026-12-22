import { settled } from '@spwn/test/double';

import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { changed, planned, shown } from '../../../contract/documents.ts';
import { installing, removal, updating } from '../__setup__/asked.ts';
import { following, inWorld, planOf } from '../__setup__/store.ts';
import type { World } from '../__setup__/world.adapter.ts';

const tool = '@fleet/tool';

// value: each manager Spwn brings to an Ubuntu by a script, the way a tool names it, and what the plan says of that
// tool while the manager is to come.
const managers = [
    ['uv', 'uv: tool', 'install tool with uv for @fleet/tool, checked once uv is installed'],
    ['bun', 'bun: tool', 'install tool with bun for @fleet/tool, checked once Bun is installed'],
    [
        'mise',
        'mise: node',
        'install node with mise for @fleet/tool, checked once mise is installed',
    ],
] as const;

// value: what is said of a tool whose receipt cannot be read without its manager, and how it comes back.
const left = `${tool}: left tool, the installed copy is missing or its receipt is unreadable`;
const givenBack = `${left}. If it is missing, an apply brings it back`;

// value: what a run that changes the machine starts with, of the managers and of root.
const acts = /tool install|use --path| add -g|uninstall|remove|sudo/u;

// value: an Ubuntu whose file names a manager and a tool of it, both installed by Spwn.
async function installed(manager: string, line: string) {
    const manifest = `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        ${line}\n`;
    const names = [`@spwn/${manager}`, tool];
    const dev = inWorld(
        'linux',
        { beside: new Map([[tool, manifest]]), store: true },
        new Map(),
        following({ plugins: JSON.stringify(names) }),
    );
    const [exit] = await dev.command(...installing(`@spwn/${manager}`));
    const [second] = await dev.command(...installing(tool));
    if (exit !== 0 || second !== 0) {
        throw new Error(`${manager} is not installed: ${dev.ran.join('\n')}`);
    }
    return { dev, names };
}

// value: the plan of the plugins named: its refusal, or each step's words.
async function told(dev: World, ...names: readonly string[]): Promise<readonly string[] | string> {
    const [exit, output, error] = await planOf(dev, ...names);
    return exit === 0 ? strict(output, planned).steps.map((step) => step.does) : error;
}

// value: the root's word in a night: never given.
async function noRoot(): Promise<never> {
    return await Promise.reject(new Error('the night asks no root'));
}

afterEach(settled);

describe('lost', () => {
    // invariant: a manager Spwn brought and a person removed by hand is planned as on a machine that never had it: the
    // plan shows the steps that bring it back, before what needs it, and nothing runs until they are agreed to.
    test.each(managers)(
        '%s removed by hand is planned again, before what needs it',
        async (manager, line, waits) => {
            // Given - a machine that needs nothing, and its manager taken off it by hand
            const { dev, names } = await installed(manager, line);
            const settledPlan = await told(dev, ...names);
            dev.held.delete(manager);
            const from = dev.ran.length;

            // When - its file is planned
            const steps = await told(dev, ...names);

            // Then - the manager comes back first, then its tool, and the plan changed nothing
            expect(settledPlan).toStrictEqual([]);
            expect(steps).toStrictEqual([expect.stringContaining(`@spwn/${manager}`), waits]);
            expect(dev.ran.slice(from).filter((one) => acts.test(one))).toStrictEqual([]);
        },
    );

    // invariant: a manager whose file is where its script puts it is there, though the shell finds no program of its
    // name: its script is never run over it, and what needs it says its list cannot be read.
    test.each(managers)(
        '%s still where its script put it is not planned again',
        async (manager, line) => {
            // Given - a machine whose shell no longer finds a manager that is still in its folder
            const { dev, names } = await installed(manager, line);
            dev.held.delete(manager);
            dev.held.add(
                manager === 'bun' ? 'path:~/.bun/bin/bun' : `path:~/.local/bin/${manager}`,
            );

            // When - the manager is planned alone, then with its tool
            const alone = await told(dev, `@spwn/${manager}`);
            const both = await told(dev, ...names);

            // Then - the manager plans nothing, and its tool refuses
            expect(alone).toStrictEqual([]);
            expect(both).toContain('cannot read package inventory with');
        },
    );

    // invariant: an update brings no manager back, by its name, by the machine's or by the file's: it says so, exit 0.
    test.each(managers)('an update says %s is gone, and runs nothing', async (manager, line) => {
        // Given - a machine whose manager was taken off it by hand
        const { dev } = await installed(manager, line);
        dev.held.delete(manager);
        const from = dev.ran.length;

        // When - the manager is updated by its name, then the whole machine, then what its file names
        const named = await dev.command(...updating(`@spwn/${manager}`));
        const whole = await dev.command(...updating());
        const key = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
        const day = given(background());
        const plan = key === undefined ? undefined : await updatesOf(key)?.(day, dev);

        // Then - each says the same, and no script is fetched or run: uv's index alone is read, for its tool
        const says = `@spwn/${manager}: ${manager} is no longer on the machine, and an update never brings it back: an apply does`;
        const all = manager === 'mise' ? [says] : [says, givenBack];
        expect([named[0], whole[0], plan?.steps]).toStrictEqual([0, 0, []]);
        expect([
            strict(named[1], changed).notices,
            strict(whole[1], changed).notices,
            plan?.notices,
        ]).toStrictEqual([[says], all, manager === 'bun' ? all : [says]]);
        expect(
            dev.ran
                .slice(from)
                .filter((one) => acts.test(one) || one.startsWith('curl'))
                .filter((one) => !one.endsWith(' https://pypi.org/pypi/tool/json')),
        ).toStrictEqual([]);
    });

    // invariant: a night that only updates brings no manager back, and takes nothing.
    test.each(managers)(
        'a night that only updates leaves a machine that lost %s as it is',
        async (manager, line) => {
            // Given - a machine whose manager was taken off it by hand
            const { dev } = await installed(manager, line);
            dev.held.delete(manager);
            const before = [...dev.held].toSorted();
            const from = dev.ran.length;

            // When - its night is planned and carried
            const key = (dev.part.keys ?? []).find((one) => one.name === 'plugins');
            const night = withheld(background());
            const moves = key === undefined ? undefined : updatesOf(key);
            const plan = await moves?.(night, dev);
            const [ran, failed] = (await plan?.carry?.(night, noRoot)) ?? [];

            // Then - no step, no failure, and nothing moved
            expect([plan?.steps, ran, failed]).toStrictEqual([[], [], undefined]);
            expect(plan?.notices).toStrictEqual([
                expect.stringContaining(`${manager} is no longer`),
                ...(manager === 'bun' ? [givenBack] : []),
            ]);
            expect(dev.ran.slice(from).filter((one) => acts.test(one))).toStrictEqual([]);
            expect([...dev.held].toSorted()).toStrictEqual(before);
        },
    );

    // invariant: a tool is Spwn's by a receipt its manager alone can show: with the manager gone it is left, and said.
    test.each(managers.filter(([manager]) => manager !== 'mise'))(
        'a tool of a lost %s is left by an update and by a removal, which say so',
        async (manager, line) => {
            // Given - a machine whose manager was taken off it by hand
            const { dev } = await installed(manager, line);
            dev.held.delete(manager);
            const from = dev.ran.length;

            // When - its tool is updated, then removed
            const updated = await dev.command(...updating(tool));
            const removed = await dev.command(...removal(tool));

            // Then - each says it is left, exit 0, and nothing ran
            expect([updated[0], strict(updated[1], changed).notices]).toStrictEqual([
                0,
                [givenBack],
            ]);
            expect([removed[0], strict(removed[1], changed).notices]).toStrictEqual([0, [left]]);
            expect(dev.ran.slice(from).filter((one) => acts.test(one))).toStrictEqual([]);
        },
    );

    // invariant: Spwn keeps no record of a tool of these managers, which hold their own: an update or a removal of it is
    // refused by its name, whether its manager is there or not, and runs nothing.
    test.each(managers.filter(([manager]) => manager === 'mise'))(
        'a tool of a lost %s is updated and removed by no one',
        async (manager, line) => {
            // Given - a machine whose manager was taken off it by hand
            const { dev } = await installed(manager, line);
            dev.held.delete(manager);
            const from = dev.ran.length;

            // When - its tool is updated, then removed
            const updated = await dev.command(...updating(tool));
            const removed = await dev.command(...removal(tool));
            const refusal = `plugins.not-installed: ${tool}`;

            // Then - each refusal names the tool, and nothing ran
            expect(updated[2]).toContain(refusal);
            expect(removed[2]).toContain(refusal);
            expect(dev.ran.slice(from).filter((one) => acts.test(one))).toStrictEqual([]);
        },
    );

    // invariant: a tool its manager holds is shown as there though Spwn keeps no record of it, and a manager taken off
    // the machine by hand is shown as not there though its record stands.
    test.each(managers)(
        'a tool of %s is shown as there, and the manager only while it is',
        async (manager, line) => {
            // Given - a machine that holds both, before and after its manager is taken off it
            const { dev } = await installed(manager, line);
            const installedOf = async (plugin: string): Promise<boolean> => {
                const [, output] = await dev.command('plugins', 'show', '--on', 'dev', plugin);
                return strict(output, shown).installed;
            };

            // When - each is shown
            const both = [await installedOf(tool), await installedOf(`@spwn/${manager}`)];
            dev.held.delete(manager);
            const after = await installedOf(`@spwn/${manager}`);

            // Then - both are there, then the manager is not
            expect([both, after]).toStrictEqual([[true, true], false]);
        },
    );
});
